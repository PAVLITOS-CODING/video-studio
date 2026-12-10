// Pass thresholds of the Comparison Lab (old renderer vs our engine, per scene of a story video).
// How they were chosen is documented in docs/engine/TECHNICAL_DECISIONS.md (D8): the noise floor is what two
// encodes of identical pictures already differ by; the thresholds sit below the lowest scene measured on parity
// work and well above what a visible defect (wrong font, missing element, shifted timing) produces.
export const THRESHOLDS = {
  /** mean SSIM (all planes) over the frames of one scene */
  sceneSsimMean: 0.985,
  /** lowest SSIM of any single frame */
  frameSsimMin: 0.97,
  /** mean PSNR over the frames of one scene, dB */
  scenePsnrMean: 40,
};

export function judgeScene(row, t = THRESHOLDS) {
  const why = [];
  if (row.ssimMean < t.sceneSsimMean) why.push(`SSIM mean ${row.ssimMean} < ${t.sceneSsimMean}`);
  if (row.ssimMin < t.frameSsimMin) why.push(`SSIM min ${row.ssimMin} < ${t.frameSsimMin}`);
  if (row.psnrMean < t.scenePsnrMean) why.push(`PSNR mean ${row.psnrMean} < ${t.scenePsnrMean}`);
  return { pass: why.length === 0, why: why.join("; ") };
}
