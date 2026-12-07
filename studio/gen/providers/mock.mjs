// Mock provider: same interface as a real one, costs nothing, used for tests and for trying the app without keys.
// Its "results" are made locally with FFmpeg from the inputs and are stamped "MOCK - NOT AI" in the picture.
// Test switches in the prompt: [mock-fail] -> the job fails, [mock-lost] -> the submit answer is "lost" (unknown state),
// [mock-slow] -> takes ~25 s. State is kept on disk, so recovery after a restart can be tested.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { dirs, readJson, writeJson, newId } from "../core/store.mjs";
import { ROOT } from "../../lib/env.mjs";
import { ProviderError } from "./fal.mjs";

const STATE = path.join(dirs.cache, "mock-requests.json");
const OUT = path.join(dirs.cache, "mock-out");
const FONT_DIR = path.join(ROOT, "studio", "ui", "public", "fonts");
fs.mkdirSync(OUT, { recursive: true });

const load = () => readJson(STATE, {});
const save = (s) => writeJson(STATE, s);

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd: FONT_DIR, windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`FFmpeg failed: ${err.slice(-300)}`))));
  });
}

function size(aspect, kind) {
  const base = kind === "image" ? 768 : 640;
  const a = String(aspect ?? "16:9");
  const m = /^(\d+):(\d+)$/.exec(a);
  const [w, h] = m ? [Number(m[1]), Number(m[2])] : [16, 9];
  const even = (n) => Math.round(n / 2) * 2;
  return w >= h ? [base, even((base * h) / w)] : [even((base * w) / h), base];
}

const LABEL = "drawbox=x=0:y=ih-56:w=iw:h=56:color=black@0.72:t=fill,drawtext=fontfile=PlusJakartaSans-Variable.ttf:text='MOCK - NOT AI GENERATED':fontcolor=0xffd166:fontsize=26:x=(w-tw)/2:y=h-42";

async function render(req) {
  const file = path.join(OUT, `${req.id}.${req.kind === "image" ? "png" : "mp4"}`);
  const [w, h] = size(req.input.aspect_ratio ?? req.aspect, req.kind);
  const img = req.localImage;
  if (req.kind === "image") {
    if (img) await ffmpeg(["-i", img, "-vf", `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},eq=saturation=0.6,${LABEL}`, "-frames:v", "1", file]);
    else await ffmpeg(["-f", "lavfi", "-i", `color=c=0x1b2838:s=${w}x${h}`, "-vf", LABEL, "-frames:v", "1", file]);
    return file;
  }
  const secs = Math.max(1, Number(req.seconds) || 4);
  const frames = Math.round(secs * 24);
  if (img) {
    await ffmpeg(["-loop", "1", "-i", img, "-vf", `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},zoompan=z='min(zoom+0.0016,1.25)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=24,${LABEL}`, "-t", String(secs), "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", file]);
  } else {
    await ffmpeg(["-f", "lavfi", "-i", `testsrc2=s=${w}x${h}:r=24:d=${secs}`, "-vf", `hue=s=0.25,${LABEL}`, "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "veryfast", file]);
  }
  return file;
}

export const mock = {
  id: "mock",
  label: "Mock (free test, not AI)",
  real: false,
  ready: () => ({ ok: true }),

  async uploadFile(file) {
    return `mock-upload://${file}`;
  },

  async submit({ endpoint, input, kind, seconds, aspect }) {
    const prompt = String(input.prompt ?? "");
    if (prompt.includes("[mock-lost]")) throw new ProviderError("Connection lost while sending (simulated).", { accepted: null });
    const id = newId("mock");
    const firstUrl = input.start_image_url ?? input.image_url ?? input.first_frame_url ?? input.first_frame ?? input.image_urls?.[0] ?? input.reference_images?.[0] ?? null;
    const localImage = firstUrl?.startsWith("mock-upload://") ? firstUrl.slice("mock-upload://".length) : null;
    const s = load();
    s[id] = { id, endpoint, input, kind, seconds, aspect, localImage, at: Date.now(), slow: prompt.includes("[mock-slow]"), fail: prompt.includes("[mock-fail]"), cancelled: false };
    save(s);
    return { requestId: id, statusUrl: `mock://${id}/status`, responseUrl: `mock://${id}`, cancelUrl: `mock://${id}/cancel`, queuePosition: 0 };
  },

  async status(job) {
    const r = load()[job.provider.requestId];
    if (!r) throw new ProviderError("Mock request not found.", { accepted: true });
    if (r.cancelled) return { state: "failed", error: "Cancelled", logs: [] };
    const t = (Date.now() - r.at) / 1000;
    const k = r.slow ? 5 : 1;
    if (t < 1.5 * k) return { state: "queued", queuePosition: 1, logs: [] };
    if (t < 4 * k) return { state: "processing", logs: ["mock: working"] };
    if (r.fail) return { state: "failed", error: "Simulated failure ([mock-fail])", logs: [] };
    return { state: "completed", logs: [] };
  },

  async result(job) {
    const s = load();
    const r = s[job.provider.requestId];
    if (!r.file || !fs.existsSync(r.file)) {
      r.file = await render(r);
      save(s);
    }
    return { outputs: [{ url: `mock-file://${r.file}`, type: r.kind === "image" ? "image" : "video", contentType: r.kind === "image" ? "image/png" : "video/mp4" }], seed: 42, raw: { mock: true } };
  },

  async cancel(job) {
    const s = load();
    const r = s[job.provider.requestId];
    if (!r) return { result: "not_found" };
    const st = await mock.status(job);
    if (st.state === "completed") return { result: "already_completed" };
    r.cancelled = true;
    save(s);
    return { result: st.state === "queued" ? "removed_from_queue" : "cancellation_requested" };
  },

  async billing(requestIds) {
    return requestIds.map((id) => ({ requestId: id, costTotal: 0, currency: "USD", quantity: 0, unit: "mock" }));
  },
  async balance() {
    return { available: true, amount: 0, currency: "USD", note: "mock provider" };
  },
  async download(url, dest) {
    fs.copyFileSync(url.replace(/^mock-file:\/\//, ""), dest);
    return dest;
  },
};
