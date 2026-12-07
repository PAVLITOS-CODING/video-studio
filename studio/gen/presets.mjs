// Cinematic presets. Two honest categories:
//  - NATIVE: the model has a real control for it (today: LTX 2.5 camera_motion). Set as a parameter.
//  - PROMPT: wording added to the prompt. Models follow it often but not always; the UI says so.
// Our own descriptions and wording; no third-party preset names, assets or branding.
// "preview" names a CSS/SVG animation drawn by the UI (no media files).

export const CAMERA = [
  { id: "static", name: "Locked-off", preview: "static", native: { cameraMotion: "static" }, prompt: "static locked-off camera, no camera movement, tripod shot" },
  { id: "dolly-in", name: "Dolly in", preview: "push", native: { cameraMotion: "dolly_in" }, prompt: "slow smooth dolly-in toward the subject, steady cinematic push" },
  { id: "dolly-out", name: "Dolly out", preview: "pull", native: { cameraMotion: "dolly_out" }, prompt: "slow smooth dolly-out pulling away from the subject, revealing the surroundings" },
  { id: "truck-left", name: "Truck left", preview: "slide-left", native: { cameraMotion: "dolly_left" }, prompt: "camera trucks smoothly to the left, parallel to the subject" },
  { id: "truck-right", name: "Truck right", preview: "slide-right", native: { cameraMotion: "dolly_right" }, prompt: "camera trucks smoothly to the right, parallel to the subject" },
  { id: "crane-up", name: "Crane up", preview: "rise", native: { cameraMotion: "jib_up" }, prompt: "crane shot rising upward, camera lifts smoothly to a higher angle" },
  { id: "crane-down", name: "Crane down", preview: "descend", native: { cameraMotion: "jib_down" }, prompt: "crane shot descending smoothly from above toward the subject" },
  { id: "rack-focus", name: "Rack focus", preview: "focus", native: { cameraMotion: "focus_shift" }, prompt: "rack focus, the focus shifts smoothly from foreground to the subject, shallow depth of field" },
  { id: "orbit", name: "Orbit", preview: "orbit", prompt: "smooth 180-degree orbit around the subject, camera circles at a constant distance, subject stays centered" },
  { id: "rotate-360", name: "360° turntable", preview: "spin", prompt: "the product rotates a full 360 degrees on a turntable, camera static, seamless rotation" },
  { id: "dolly-zoom", name: "Dolly zoom", preview: "vertigo", prompt: "dolly zoom (vertigo effect): the camera moves back while zooming in, the subject stays the same size and the background stretches" },
  { id: "crash-zoom", name: "Crash zoom", preview: "crash", prompt: "sudden fast crash zoom into the subject, energetic, slight motion blur" },
  { id: "tracking", name: "Tracking shot", preview: "track", prompt: "tracking shot, the camera follows the moving subject smoothly at the same speed" },
  { id: "fpv", name: "FPV fly-through", preview: "fpv", prompt: "FPV drone fly-through, fast fluid flight that dives and banks around the subject" },
  { id: "handheld", name: "Handheld", preview: "shake", prompt: "handheld camera with subtle natural shake, documentary feel" },
  { id: "macro", name: "Macro detail", preview: "macro", prompt: "extreme macro close-up, glides slowly across fine surface details and textures, very shallow depth of field" },
  { id: "bullet-time", name: "Bullet time", preview: "bullet", prompt: "bullet time: the action is frozen in mid-air while the camera sweeps around it" },
  { id: "reveal", name: "Cinematic reveal", preview: "reveal", prompt: "cinematic reveal: starts in shadow or behind a foreground element, then the subject is revealed with a dramatic light sweep" },
];

export const EFFECTS = [
  { id: "liquid-splash", name: "Liquid splash", preview: "splash", prompt: "a dynamic splash of liquid bursts around the product, droplets frozen in crisp detail", risk: "Liquids can cover or bend the label. Check the product in the result." },
  { id: "explosion", name: "Explosion burst", preview: "burst", prompt: "a powerful colourful burst explodes behind the product, debris and powder flying outward", risk: "Strong motion can distort the product." },
  { id: "fire", name: "Fire", preview: "fire", prompt: "flames curl around the product, warm flickering firelight on its surface" },
  { id: "ice", name: "Ice and frost", preview: "ice", prompt: "the product is surrounded by ice crystals and frost, cold mist, crisp blue light" },
  { id: "smoke", name: "Smoke", preview: "smoke", prompt: "soft swirling smoke drifts around the product, moody atmosphere" },
  { id: "particles", name: "Particles", preview: "particles", prompt: "glowing particles float and sparkle in the air around the product" },
  { id: "floating", name: "Floating product", preview: "float", prompt: "the product floats weightlessly in mid-air, gently bobbing and slowly rotating" },
  { id: "levitation", name: "Levitation", preview: "levitate", prompt: "the product slowly lifts off the surface and levitates, soft shadow below" },
  { id: "transformation", name: "Product transformation", preview: "morph", prompt: "the scene transforms smoothly into the final product shot", needs: "endImage", risk: "Works best with a start and an end frame (choose a first + last frame model)." },
  { id: "shatter", name: "Shattering", preview: "shatter", prompt: "a glass surface in front of the product shatters into slow-motion shards, revealing the product", risk: "The product itself may break apart; describe that only the glass breaks." },
  { id: "slow-motion", name: "Slow motion", preview: "slowmo", prompt: "ultra slow motion, high frame rate look, every detail visible" },
  { id: "dynamic-light", name: "Dynamic lighting", preview: "light", prompt: "dramatic moving light: a light beam sweeps across the product, glossy highlights travel over its surface" },
];

export const LOOKS = [
  { id: "studio", name: "Clean studio", prompt: "premium studio product photography, seamless backdrop, soft key light, crisp reflections" },
  { id: "luxury", name: "Luxury dark", prompt: "luxury commercial, dark elegant set, golden rim light, rich contrast" },
  { id: "natural", name: "Natural daylight", prompt: "natural daylight, lifestyle setting, warm and inviting" },
  { id: "neon", name: "Neon night", prompt: "neon-lit night scene, cyan and magenta reflections, wet surfaces" },
  { id: "minimal", name: "Pastel minimal", prompt: "minimalist pastel set, soft shadows, clean geometric props" },
];

export const PRODUCT_GUARD = "Keep the product exactly as in the reference image: same shape, colours, logo and label text, no deformation, no extra or missing parts.";

export function presetLibrary() {
  return { camera: CAMERA, effects: EFFECTS, looks: LOOKS };
}

/**
 * Applies the chosen presets to a normalized request for one model.
 * Returns { request, applied: [{id, name, how: "native"|"prompt", note}] }.
 */
export function applyPresets(model, request, { camera, effects = [], look, productGuard = false } = {}) {
  const req = { ...request };
  const applied = [];
  const extra = [];
  const cam = CAMERA.find((c) => c.id === camera);
  if (cam) {
    const values = model.profile?.roles?.cameraMotion?.enum ?? [];
    if (cam.native && values.includes(cam.native.cameraMotion)) {
      req.cameraMotion = cam.native.cameraMotion;
      applied.push({ id: cam.id, name: cam.name, how: "native", note: `${model.name} has a real control for this move.` });
    } else {
      extra.push(cam.prompt);
      applied.push({ id: cam.id, name: cam.name, how: "prompt", note: "Described in the prompt; the model usually follows it but this is not guaranteed." });
    }
  }
  for (const id of effects) {
    const fx = EFFECTS.find((e) => e.id === id);
    if (!fx) continue;
    extra.push(fx.prompt);
    let note = "Prompt-based effect.";
    if (fx.needs === "endImage" && !model.profile?.supports?.endImage) note += " This model has no end frame, so the result is less controlled.";
    if (fx.risk) note += ` ${fx.risk}`;
    applied.push({ id: fx.id, name: fx.name, how: "prompt", note });
  }
  const lk = LOOKS.find((l) => l.id === look);
  if (lk) {
    extra.push(lk.prompt);
    applied.push({ id: lk.id, name: lk.name, how: "prompt", note: "Lighting and set described in the prompt." });
  }
  if (productGuard) extra.push(PRODUCT_GUARD);
  if (extra.length) req.prompt = [req.prompt?.trim(), ...extra].filter(Boolean).join(". ");
  return { request: req, applied };
}
