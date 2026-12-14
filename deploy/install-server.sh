#!/usr/bin/env bash
# Sets up (or updates) the online xFlow Studio on a fresh Ubuntu 24.04 x86_64 server. Run as root:
#   curl -fsSL https://raw.githubusercontent.com/PAVLITOS-CODING/video-studio/main/deploy/install-server.sh -o install-server.sh
#   sudo bash install-server.sh
# Running it again updates the studio (git pull, packages, restart). Guide: docs/SERVER.md
#
# Options (environment variables):
#   STUDIO_BRANCH=main        branch to run
#   TUNNEL_TOKEN=...          Cloudflare Tunnel token (Zero Trust > Networks > Tunnels > your tunnel > install command)
set -euo pipefail

BRANCH="${STUDIO_BRANCH:-main}"
REPO="https://github.com/PAVLITOS-CODING/video-studio.git"
HOME_DIR=/opt/xflow-studio
APP="$HOME_DIR/app"
ENV_DIR=/etc/xflow-studio
ENV_FILE="$ENV_DIR/studio.env"
SVC=xflow-studio

say() { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok() { printf '   \033[32mOK\033[0m %s\n' "$*"; }
die() { printf '\n\033[1;31mSTOPPED: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "Run it as root: sudo bash install-server.sh"
[ "$(uname -m)" = x86_64 ] || die "This server is $(uname -m). The studio needs an Intel/AMD (x86_64) server, not ARM."
. /etc/os-release
[ "${ID:-}" = ubuntu ] || echo "   Warning: tested on Ubuntu 24.04; this is ${PRETTY_NAME:-unknown}."

say "1/9 System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg ufw unattended-upgrades \
  ffmpeg python3 python3-venv python3-dev build-essential libsndfile1 espeak-ng \
  fonts-dejavu-core fonts-noto-core >/dev/null
ok "git, ffmpeg $(ffmpeg -version | head -1 | awk '{print $3}'), python $(python3 --version | awk '{print $2}')"

say "2/9 Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq && apt-get install -y -qq nodejs >/dev/null
fi
ok "node $(node --version)"

say "3/9 Studio user and code"
id studio >/dev/null 2>&1 || useradd --system --home-dir "$HOME_DIR" --create-home --shell /usr/sbin/nologin studio
as_studio() { runuser -u studio -- env HOME="$HOME_DIR" "$@"; }
if [ -d "$APP/.git" ]; then
  as_studio git -C "$APP" fetch --quiet origin "$BRANCH"
  as_studio git -C "$APP" checkout --quiet "$BRANCH"
  as_studio git -C "$APP" merge --ff-only --quiet "origin/$BRANCH" || die "The code on the server has local changes; it was not updated."
else
  as_studio git clone --quiet --branch "$BRANCH" "$REPO" "$APP"
fi
ok "$(as_studio git -C "$APP" log -1 --format='%h %s')"

say "4/9 Studio packages"
(cd "$APP/studio" && as_studio npm ci --no-audit --no-fund --silent)
ok "AI studio packages"
(cd "$APP" && as_studio node studio/cli.mjs motion-setup | tail -2)
(cd "$APP/tools/motion" && npx --yes playwright install-deps chromium >/dev/null 2>&1) || echo "   Warning: browser libraries could not be installed; motion design may fail."
ok "motion-design browser"

say "5/9 Voice and animation engine (Python)"
VENV="$APP/tools/tts-venv"
[ -x "$VENV/bin/python" ] || as_studio python3 -m venv "$VENV"
as_studio "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check --upgrade pip
as_studio "$VENV/bin/python" -m pip install --quiet --disable-pip-version-check -r "$APP/requirements-tts.txt"
ok "voice and OpenCV packages"

say "6/9 Models (about 520 MB, once)"
M="$APP/tools/models/kokoro"
as_studio mkdir -p "$M"
BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  if [ -s "$M/$f" ] && [ "$(stat -c %s "$M/$f")" -gt 20000000 ]; then ok "$f (already there)"; continue; fi
  as_studio curl -fL --retry 3 -C - -o "$M/$f" "$BASE/$f" || die "Download of $f failed."
  ok "$f"
done
as_studio "$VENV/bin/python" -I "$APP/studio/py/vision_models.py" || echo "   Warning: image models will be downloaded the first time they are needed."

say "7/9 Settings file ($ENV_FILE)"
install -d -m 0750 -o root -g studio "$ENV_DIR"
if [ ! -f "$ENV_FILE" ]; then
  install -m 0640 -o root -g studio "$APP/deploy/studio.env.example" "$ENV_FILE"
  echo "   Created. Fill it in (nano $ENV_FILE), then: systemctl restart $SVC"
else
  ok "kept your existing settings"
fi

say "8/9 Background service"
install -m 0644 "$APP/deploy/xflow-studio.service" "/etc/systemd/system/$SVC.service"
systemctl daemon-reload
systemctl enable --quiet "$SVC"
if grep -q '^CF_ACCESS_AUD=.\+' "$ENV_FILE" && grep -q '^ANTHROPIC_API_KEY=.\+' "$ENV_FILE"; then
  systemctl restart "$SVC"
  sleep 3
  systemctl is-active --quiet "$SVC" && ok "studio is running (port 4173, local only)" || { journalctl -u "$SVC" -n 20 --no-pager; die "The studio did not start (see the lines above)."; }
else
  echo "   Not started yet: $ENV_FILE still needs CF_ACCESS_AUD and ANTHROPIC_API_KEY (see docs/SERVER.md)."
fi

say "9/9 Cloudflare Tunnel and firewall"
if ! command -v cloudflared >/dev/null; then
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" > /etc/apt/sources.list.d/cloudflared.list
  apt-get update -qq && apt-get install -y -qq cloudflared >/dev/null
fi
ok "cloudflared $(cloudflared --version 2>/dev/null | awk '{print $3}')"
if [ -n "${TUNNEL_TOKEN:-}" ] && ! systemctl is-active --quiet cloudflared; then
  cloudflared service install "$TUNNEL_TOKEN" >/dev/null 2>&1 && ok "tunnel connected" || echo "   Warning: the tunnel could not be installed; check the token."
elif systemctl is-active --quiet cloudflared; then ok "tunnel already running"
else echo "   Tunnel not set up yet: run again with TUNNEL_TOKEN=... (docs/SERVER.md, step 5)."; fi
# only SSH is open to the internet; the studio is reached through the tunnel
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null
ok "firewall: only SSH open"
dpkg-reconfigure -f noninteractive unattended-upgrades >/dev/null 2>&1 || true

say "Done"
echo "   Status:  systemctl status $SVC      Logs:  journalctl -u $SVC -f"
echo "   Update:  sudo STUDIO_BRANCH=$BRANCH bash $APP/deploy/install-server.sh"
