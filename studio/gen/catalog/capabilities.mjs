// Turns a model's real input schema (OpenAPI, from the provider) into a normalized capability profile,
// and a normalized request into that model's native input. Models name the same idea differently
// (image_url / start_image_url / first_frame_url; duration 5 / "5" / "5s"), so nothing here is per-model code:
// a role is only "supported" when the model's own schema has a matching field.

/** OpenAPI 3 document -> { properties: {name: {type, enum, min, max, default, nullable, items}}, required: [] } */
export function normalizeOpenApi(openapi) {
  const schemas = openapi?.components?.schemas ?? {};
  const deref = (s) => {
    if (!s) return {};
    if (s.$ref) return { ...deref(schemas[s.$ref.split("/").pop()]), ...Object.fromEntries(Object.entries(s).filter(([k]) => k !== "$ref")) };
    if (s.allOf?.length === 1) return { ...deref(s.allOf[0]), ...Object.fromEntries(Object.entries(s).filter(([k]) => k !== "allOf")) };
    return s;
  };
  const post = Object.values(openapi?.paths ?? {}).map((p) => p.post).find((p) => p?.requestBody);
  const input = deref(post?.requestBody?.content?.["application/json"]?.schema);
  const properties = {};
  for (const [name, raw] of Object.entries(input.properties ?? {})) {
    const s = deref(raw);
    const variants = (s.anyOf ?? s.oneOf ?? []).map(deref);
    const real = variants.filter((v) => v.type !== "null");
    const nullable = variants.some((v) => v.type === "null");
    const base = real.length === 1 ? { ...real[0], ...s } : s;
    let enumv = base.enum ?? real.find((v) => v.enum)?.enum;
    // mixed enums such as [6, 8, 10, "auto"]
    if (!enumv && real.length > 1 && real.every((v) => v.enum || v.const !== undefined)) enumv = real.flatMap((v) => v.enum ?? [v.const]);
    const type = base.type ?? (real.length ? [...new Set(real.map((v) => v.type).filter(Boolean))].join("|") : enumv ? typeof enumv[0] : "unknown");
    properties[name] = {
      type,
      ...(enumv ? { enum: enumv } : {}),
      ...(base.minimum !== undefined ? { min: base.minimum } : {}),
      ...(base.maximum !== undefined ? { max: base.maximum } : {}),
      ...(base.default !== undefined ? { default: base.default } : {}),
      ...(base.maxItems !== undefined ? { maxItems: base.maxItems } : {}),
      ...(nullable ? { nullable: true } : {}),
      ...(base.description ? { description: String(base.description).slice(0, 300) } : {}),
    };
  }
  return { properties, required: input.required ?? [] };
}

// normalized role -> candidate native field names, in order of preference
const ROLES = {
  prompt: ["prompt"],
  negativePrompt: ["negative_prompt"],
  startImage: ["start_image_url", "image_url", "first_frame_url", "first_frame"],
  endImage: ["end_image_url", "last_frame_url", "last_frame"],
  middleImages: ["middle_image_urls"],
  referenceImages: ["image_urls", "reference_image_urls", "reference_images"],
  referenceVideos: ["video_urls"],
  sourceVideo: ["video_url"],
  referenceAudio: ["audio_urls"],
  duration: ["duration"],
  resolution: ["resolution"],
  imageSize: ["image_size"],
  aspectRatio: ["aspect_ratio"],
  audio: ["generate_audio", "audio"],
  seed: ["seed"],
  cameraMotion: ["camera_motion"],
  draft: ["draft"],
  hdr: ["hdr"],
  numImages: ["num_images"],
  task: ["task"],
  fps: ["fps"],
};

export function profileFromSchema(schema, model) {
  const props = schema?.properties ?? {};
  const roles = {};
  for (const [role, names] of Object.entries(ROLES)) {
    const field = names.find((n) => props[n]);
    if (field) roles[role] = { field, ...props[field], required: (schema.required ?? []).includes(field) };
  }
  // a model that takes image_urls as its *main* input (image edit) uses them as references, not a start frame
  if (model?.mode === "image-edit" && roles.startImage?.field === "image_url" && roles.referenceImages) delete roles.startImage;
  const durations = durationChoices(roles.duration);
  return {
    roles,
    durations,
    resolutions: roles.resolution?.enum?.filter((r) => r !== "auto") ?? (roles.imageSize?.enum ?? null),
    aspectRatios: roles.aspectRatio?.enum ?? null,
    supports: Object.fromEntries(Object.keys(ROLES).map((r) => [r, Boolean(roles[r])])),
    // the fields the person cannot set but the model requires (shown as a warning if a request lacks them)
    required: schema?.required ?? [],
  };
}

function durationChoices(d) {
  if (!d) return null;
  if (d.enum) return d.enum.map((v) => (typeof v === "number" ? v : Number.parseInt(String(v), 10))).filter((n) => Number.isFinite(n));
  if (/integer|number/.test(d.type) && d.min !== undefined && d.max !== undefined) {
    const out = [];
    for (let s = Math.ceil(d.min); s <= d.max; s++) out.push(s);
    return out;
  }
  return null;
}

/** The value in the shape the model's schema expects (5 -> "5", "5s" or 5). */
function encodeDuration(d, seconds) {
  if (d.enum) {
    const hit = d.enum.find((v) => (typeof v === "number" ? v : Number.parseInt(String(v), 10)) === seconds);
    if (hit === undefined) throw new Error(`This model cannot make a ${seconds} s clip. Choose one of: ${durationChoices(d).join(", ")} s.`);
    return hit;
  }
  if (d.min !== undefined && seconds < d.min) throw new Error(`This model needs at least ${d.min} s.`);
  if (d.max !== undefined && seconds > d.max) throw new Error(`This model allows at most ${d.max} s.`);
  return /integer|number/.test(d.type) ? seconds : String(seconds);
}

/**
 * Normalized request -> native provider input. Throws a plain-language error for anything the model does not
 * support, instead of silently dropping it (we never promise a feature the model does not have).
 * req: { prompt, negativePrompt, startImage, endImage, middleImages[], referenceImages[], referenceVideos[], sourceVideo,
 *        referenceAudio[], duration, resolution, aspectRatio, audio, seed, cameraMotion, draft, hdr, numImages, task }
 * Image/video fields must already be provider URLs.
 */
export function buildInput(profile, req) {
  const r = profile.roles;
  const input = {};
  const unsupported = [];
  const put = (role, value, label) => {
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) return;
    if (!r[role]) return unsupported.push(label);
    const spec = r[role];
    if (spec.enum && !Array.isArray(value) && !spec.enum.includes(value)) throw new Error(`${label}: "${value}" is not available for this model (choose ${spec.enum.join(", ")}).`);
    if (spec.maxItems && Array.isArray(value) && value.length > spec.maxItems) throw new Error(`${label}: this model takes at most ${spec.maxItems}.`);
    if (typeof value === "number" && spec.min !== undefined && value < spec.min) throw new Error(`${label}: minimum ${spec.min}.`);
    if (typeof value === "number" && spec.max !== undefined && value > spec.max) throw new Error(`${label}: maximum ${spec.max}.`);
    input[spec.field] = value;
  };
  put("prompt", req.prompt?.trim(), "Prompt");
  put("negativePrompt", req.negativePrompt?.trim(), "Negative prompt");
  put("startImage", req.startImage, "Start image");
  put("endImage", req.endImage, "End frame");
  put("middleImages", req.middleImages, "Middle frames");
  put("referenceImages", req.referenceImages, "Reference images");
  put("referenceVideos", req.referenceVideos, "Reference / motion video");
  put("sourceVideo", req.sourceVideo, "Source video");
  put("referenceAudio", req.referenceAudio, "Reference audio");
  put("resolution", req.resolution, "Resolution");
  if (req.resolution && !r.resolution && r.imageSize) put("imageSize", req.resolution, "Image size");
  put("aspectRatio", req.aspectRatio, "Aspect ratio");
  if (req.audio !== undefined && req.audio !== null) {
    if (r.audio) input[r.audio.field] = Boolean(req.audio);
    else if (req.audio) unsupported.push("Audio");
  }
  if (req.seed !== undefined && req.seed !== null && req.seed !== "") put("seed", Math.trunc(Number(req.seed)), "Seed");
  put("cameraMotion", req.cameraMotion, "Native camera move");
  if (req.draft) put("draft", true, "Draft mode");
  if (req.hdr) put("hdr", true, "HDR");
  put("numImages", req.numImages, "Number of images");
  put("task", req.task, "Task");
  if (req.duration !== undefined && req.duration !== null) {
    if (!r.duration) unsupported.push("Duration");
    else input[r.duration.field] = encodeDuration(r.duration, Math.round(Number(req.duration)));
  }
  if (unsupported.length) throw new Error(`This model does not support: ${unsupported.join(", ")}. Choose another model or remove it.`);
  const missing = Object.values(r).filter((spec) => spec.required && input[spec.field] === undefined).map((s) => s.field);
  if (missing.length) throw new Error(`This model needs: ${missing.join(", ")}.`);
  return input;
}
