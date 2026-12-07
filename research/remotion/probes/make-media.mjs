// Generates the media fixtures (reproducible, no downloads) into research/remotion/fixtures/public/:
//   counter30.mp4  640x360, 30 fps, 90 frames; counter25.mp4  640x360, 25 fps, 75 frames
//   Every frame shows its own index as a barcode: marker cell + VBITS bits, MSB first, CELL px squares
//   from (VX0, VY0); white = 1, black = 0, background gray. Encoded all-intra so any frame decodes alone.
//   test-card.png  800x600 colour bars + text (ffmpeg testsrc2), for <Img>.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const VCELL = 32, VX0 = 16, VY0 = 16, VBITS = 10, VW = 640, VH = 360;
const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.resolve(here, "../fixtures/public");

function frameRgb(index) {
  const buf = Buffer.alloc(VW * VH * 3, 0x80);
  const cells = [1];
  for (let b = VBITS - 1; b >= 0; b--) cells.push((index >> b) & 1);
  cells.forEach((on, c) => {
    for (let y = VY0; y < VY0 + VCELL; y++)
      for (let x = VX0 + c * VCELL; x < VX0 + (c + 1) * VCELL; x++) buf.fill(on ? 0xff : 0x00, (y * VW + x) * 3, (y * VW + x) * 3 + 3);
  });
  // a moving bar so motion is visible to a human too
  const bx = (index * 7) % (VW - 40);
  for (let y = 200; y < 340; y++) buf.fill(0xd0, (y * VW + bx) * 3, (y * VW + bx + 40) * 3);
  return buf;
}

function makeCounter(file, fps, frames) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${VW}x${VH}`, "-r", String(fps), "-i", "-",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-g", "1", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
    p.on("error", reject);
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exit ${c}`))));
    for (let i = 0; i < frames; i++) p.stdin.write(frameRgb(i));
    p.stdin.end();
  });
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1].endsWith("make-media.mjs")) {
  fs.mkdirSync(pub, { recursive: true });
  await makeCounter(path.join(pub, "counter30.mp4"), 30, 90);
  await makeCounter(path.join(pub, "counter25.mp4"), 25, 75);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=800x600:rate=1", "-frames:v", "1", path.join(pub, "test-card.png")]);
  fs.copyFileSync(path.join(pub, "test-card.png"), path.join(pub, "test card #1 Ελλάδα.png"));
  // pure tones for the audio experiment: 4 s, 48 kHz mono, amplitude 0.5
  for (const hz of [440, 660, 880])
    execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `sine=frequency=${hz}:sample_rate=48000:duration=4`, "-af", "volume=0.5", "-c:a", "pcm_s16le", path.join(pub, `tone${hz}.wav`)]);
  for (const f of fs.readdirSync(pub)) console.log(f, fs.statSync(path.join(pub, f)).size);
}
