// INTERNAL MIGRATION ADAPTER: old `@remotion/google-fonts/<Family>` imports resolve here (engine/node/bundle.mjs
// generates one tiny module per family that calls this). Fonts come from the engine's local cache, never from the
// network at render time.
import { loadFamily } from "../../core/media";

export function makeLoader(family: string) {
  return (style = "normal", opts: { weights?: string[]; subsets?: string[] } = {}) => {
    const r = loadFamily(family, { style, weights: opts.weights, subsets: opts.subsets });
    return { fontFamily: family, ...r, waitUntilDone: () => document.fonts.ready.then(() => undefined) };
  };
}
