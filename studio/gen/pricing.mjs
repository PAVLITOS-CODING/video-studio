// Cost estimates before a paid generation. Rates come from models.json (copied from each model's official page,
// dated). This is an ESTIMATE: the charge fal confirms afterwards (billing events API) is stored separately.
// When a request cannot be priced reliably, we say so and refuse to call it "covered by the budget".

const r4 = (n) => Math.round(n * 10000) / 10000;

function imageTier(model, size) {
  const rates = model.pricing.rates;
  if (rates[size] !== undefined) return size;
  const m = /auto_([\d.]+K)/i.exec(size ?? "");
  if (m && rates[m[1]] !== undefined) return m[1];
  // named sizes (square_hd, landscape_16_9, ...) are about 1 megapixel = the lowest tier
  return Object.keys(rates)[0];
}

/**
 * model: catalog entry. req: normalized request (duration, resolution, audio, hdr, numImages, referenceImages,
 * referenceVideoSeconds, count = how many generations).
 * Returns { perGeneration, total, currency, lines: [text], exact: bool, notes: [] }.
 */
export function estimateCost(model, req) {
  const p = model.pricing;
  const count = Math.max(1, Math.min(8, Number(req.count) || 1));
  const notes = [];
  if (p.approx) notes.push("The provider describes this price as approximate.");
  if (model.notes) notes.push(model.notes);
  let per = 0;
  const lines = [];
  if (p.type === "per_second") {
    const res = req.resolution ?? model.profile?.roles?.resolution?.default;
    const seconds = Number(req.duration);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Choose a duration so the cost can be estimated (automatic length cannot be priced in advance).");
    const withAudio = Boolean(req.audio ?? model.profile?.roles?.audio?.default);
    const table = withAudio && p.audioRates ? p.audioRates : p.rates;
    const rate = table[res];
    if (rate === undefined) throw new Error(`No published price for ${res} on ${model.name}.`);
    let billedSeconds = seconds;
    let factor = 1;
    if (req.referenceVideoSeconds > 0 && p.videoInputFactor) {
      factor = p.videoInputFactor;
      if (p.chargesInputVideoSeconds) billedSeconds += Number(req.referenceVideoSeconds);
      notes.push(`With video inputs the provider multiplies the price by ${p.videoInputFactor} and also bills the input video seconds.`);
    }
    per = rate * billedSeconds * factor;
    lines.push(`${billedSeconds} s × $${rate}/s (${res}${p.audioRates ? (withAudio ? ", with audio" : ", no audio") : ""})${factor !== 1 ? ` × ${factor}` : ""}`);
    if (req.hdr && p.addons?.hdr) {
      const add = p.addons.hdr[res];
      if (add === undefined) throw new Error(`HDR has no published price at ${res}.`);
      per += add * seconds;
      lines.push(`HDR: ${seconds} s × $${add}/s`);
    }
    if (req.draft) notes.push("Draft mode pricing is not published; this estimate is an upper bound.");
  } else if (p.type === "per_image") {
    const tier = imageTier(model, req.resolution);
    const n = Math.max(1, Number(req.numImages) || 1);
    const inputs = (req.referenceImages ?? []).length + (req.startImage ? 1 : 0);
    per = n * (p.rates[tier] + (p.perInputImage ?? 0) * inputs);
    lines.push(`${n} image(s) × $${p.rates[tier]} (${tier})${p.perInputImage && inputs ? ` + ${inputs} input image(s) × $${p.perInputImage} per output` : ""}`);
  } else if (p.type === "credits") {
    // Flow subscription credits. flat: one price per generation; perSecond: { "<res>": [rate up to tierAt s, rate after] }
    if (p.flat !== undefined) {
      per = p.flat;
      lines.push(`${p.flat} credits per ${model.kind === "image" ? "image" : `${p.fixedSeconds ?? ""} s clip`.trim()}`);
    } else {
      const res = req.resolution ?? model.profile?.roles?.resolution?.default;
      const seconds = Number(req.duration);
      if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Choose a duration so the credits can be counted.");
      const t = p.perSecond?.[res];
      if (!t) throw new Error(`No credit price for ${res} on ${model.name}.`);
      const first = Math.min(seconds, p.tierAt);
      const rest = Math.max(0, seconds - p.tierAt);
      per = first * t[0] + rest * t[1];
      lines.push(`${first} s × ${t[0]} credits (${res})${rest ? ` + ${rest} s × ${t[1]} credits after ${p.tierAt} s` : ""}`);
    }
  } else throw new Error(`Unknown pricing type for ${model.name}.`);
  if (count > 1) lines.push(`× ${count} generations`);
  return { perGeneration: r4(per), total: r4(per * count), count, currency: p.type === "credits" ? "credits" : "USD", lines, notes, source: p.source, checked: p.checked, exact: !p.approx && !req.draft };
}

/** Cheapest-first comparison of every model that can do this kind of request. */
export function compareModels(models, req) {
  return models
    .map((m) => {
      try {
        const res = m.profile?.resolutions?.includes(req.resolution) ? req.resolution : m.profile?.resolutions?.find((x) => /720|768|1K|1k/.test(x)) ?? m.profile?.resolutions?.[0];
        const dur = m.profile?.durations ? (m.profile.durations.includes(Number(req.duration)) ? Number(req.duration) : m.profile.durations.reduce((a, b) => (Math.abs(b - req.duration) < Math.abs(a - req.duration) ? b : a))) : req.duration;
        const e = estimateCost(m, { ...req, resolution: res, duration: dur, count: 1 });
        return { id: m.id, name: m.name, tier: m.tier, provider: m.provider, currency: e.currency, resolution: res, duration: dur, cost: e.perGeneration, perSecond: m.kind === "video" ? r4(e.perGeneration / dur) : null };
      } catch (e) {
        return { id: m.id, name: m.name, tier: m.tier, error: e.message };
      }
    })
    .sort((a, b) => (a.cost ?? 1e9) - (b.cost ?? 1e9));
}
