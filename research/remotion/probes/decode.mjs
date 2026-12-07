// Pixel readers for the fixtures' barcodes. Pure functions over raw RGB; reading PNGs goes through ffmpeg.
import { execFileSync } from "node:child_process";
import { BITS, CELL, OFFSET, ROW_H, ROW_Y0, X0 } from "./layout.mjs";
import { VBITS, VCELL, VX0, VY0, VW } from "./make-media.mjs";

/** Reads a PNG (or any image ffmpeg knows) into { w, h, px: Buffer rgb24 }. */
export function readImage(file) {
  const [w, h] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]).toString().trim().split(",").map(Number);
  const px = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: w * h * 3 + 1024 });
  return { w, h, px };
}
const lum = (img, x, y) => {
  const i = (Math.round(y) * img.w + Math.round(x)) * 3;
  return (img.px[i] + img.px[i + 1] + img.px[i + 2]) / 3;
};

/** FrameCode row → number, or null when the row is not mounted (gray marker). */
export function readRow(img, row) {
  const y = ROW_Y0 + row * ROW_H + CELL / 2;
  const marker = lum(img, X0 + CELL / 2, y);
  if (marker < 200) return null;
  let v = 0;
  for (let b = 1; b <= BITS; b++) v = (v << 1) | (lum(img, X0 + b * CELL + CELL / 2, y) > 128 ? 1 : 0);
  return v - OFFSET;
}

/** Source-video barcode inside a tile scaled from VW wide to tileW. Returns frame index or null. */
export function readVideoTile(img, left, top, tileW) {
  const k = tileW / VW;
  const y = top + (VY0 + VCELL / 2) * k;
  const marker = lum(img, left + (VX0 + VCELL / 2) * k, y);
  if (marker < 200) return null;
  let v = 0;
  for (let b = 1; b <= VBITS; b++) v = (v << 1) | (lum(img, left + (VX0 + b * VCELL + VCELL / 2) * k, y) > 128 ? 1 : 0);
  return v;
}
