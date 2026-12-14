// Online mode (studio.xflow.gr): who is asking, and what they may do.
// The studio still listens on 127.0.0.1 only; Cloudflare Tunnel brings the requests in, and Cloudflare Access
// signs people in with a one-time code sent to their email. Every request carries Access's signed token
// (Cf-Access-Jwt-Assertion); it is checked here against Cloudflare's public keys, so a request that did not come
// through Access (or a forged header) is refused even if something else on the server could reach the port.
//
// Environment (set in /etc/xflow-studio/studio.env by deploy/install-server.sh):
//   STUDIO_SERVER=1                      turn online mode on (off = the normal single-person desktop studio)
//   STUDIO_PUBLIC_HOST=studio.xflow.gr   the address people open
//   CF_ACCESS_TEAM_DOMAIN=<team>.cloudflareaccess.com
//   CF_ACCESS_AUD=<the Access application's AUD tag>
//   STUDIO_ADMINS=a@x.gr,b@x.gr          may use the AI Studio (paid clips, keys, budgets) and see every video
//   STUDIO_STORY=on                      allow story videos (off until the native renderer replaces Remotion)
import crypto from "node:crypto";

const list = (v) => String(v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export function serverConfig(env = process.env) {
  return {
    on: env.STUDIO_SERVER === "1",
    host: String(env.STUDIO_PUBLIC_HOST ?? "").toLowerCase(),
    team: String(env.CF_ACCESS_TEAM_DOMAIN ?? "").toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, ""),
    aud: String(env.CF_ACCESS_AUD ?? ""),
    admins: list(env.STUDIO_ADMINS),
    story: env.STUDIO_STORY === "on",
  };
}

/** Refuses to start online mode with a half-filled configuration (it would either lock everyone out or let anyone in). */
export function checkServerConfig(c) {
  if (!c.on) return [];
  const missing = [];
  if (!c.host) missing.push("STUDIO_PUBLIC_HOST");
  if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(c.team)) missing.push("CF_ACCESS_TEAM_DOMAIN (like yourteam.cloudflareaccess.com)");
  if (!/^[0-9a-f]{32,}$/i.test(c.aud)) missing.push("CF_ACCESS_AUD (the Application Audience tag)");
  if (!c.admins.length) missing.push("STUDIO_ADMINS");
  return missing;
}

const b64url = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

let keyCache = { at: 0, keys: new Map(), team: "" };
async function accessKeys(team, fetchImpl = fetch, { force = false } = {}) {
  if (!force && keyCache.team === team && Date.now() - keyCache.at < 3600_000 && keyCache.keys.size) return keyCache.keys;
  const r = await fetchImpl(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error(`Cloudflare Access keys could not be loaded (HTTP ${r.status}).`);
  const { keys = [] } = await r.json();
  const map = new Map(keys.filter((k) => k.kid && k.kty === "RSA").map((k) => [k.kid, crypto.createPublicKey({ key: k, format: "jwk" })]));
  keyCache = { at: Date.now(), keys: map, team };
  return map;
}

/** Tests only. */
export function resetAccessKeysForTests() {
  keyCache = { at: 0, keys: new Map(), team: "" };
}

/** Verifies a Cloudflare Access token; returns its claims or throws. */
export async function verifyAccessToken(token, c, { fetchImpl = fetch, now = Date.now() } = {}) {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) throw new Error("no token");
  const header = JSON.parse(b64url(parts[0]).toString("utf8"));
  if (header.alg !== "RS256") throw new Error("unexpected algorithm");
  let keys = await accessKeys(c.team, fetchImpl);
  if (!keys.has(header.kid)) keys = await accessKeys(c.team, fetchImpl, { force: true }); // keys rotate
  const key = keys.get(header.kid);
  if (!key) throw new Error("unknown key");
  const ok = crypto.verify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), key, b64url(parts[2]));
  if (!ok) throw new Error("bad signature");
  const claims = JSON.parse(b64url(parts[1]).toString("utf8"));
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(c.aud)) throw new Error("wrong audience");
  if (claims.iss !== `https://${c.team}`) throw new Error("wrong issuer");
  const t = now / 1000;
  if (!(claims.exp > t - 30)) throw new Error("expired");
  if (claims.nbf && claims.nbf > t + 30) throw new Error("not yet valid");
  if (!claims.email) throw new Error("no email in token");
  return claims;
}

/** The signed-in person ({ email, admin }) or null. On the desktop (online mode off) it is always the local owner. */
export async function identify(req, c, opts) {
  if (!c.on) return { email: null, admin: true, local: true };
  try {
    const claims = await verifyAccessToken(req.headers["cf-access-jwt-assertion"], c, opts);
    const email = String(claims.email).toLowerCase();
    return { email, admin: c.admins.includes(email), local: false };
  } catch {
    return null;
  }
}

/** Whether `user` may see/change a job or batch owned by `owner` (old jobs without an owner: admins only). */
export function mayAccess(user, owner) {
  if (!user) return false;
  if (user.local || user.admin) return true;
  return Boolean(owner) && owner === user.email;
}
