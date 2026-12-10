// Local font cache. A family (OFL fonts from Google Fonts: Inter, Noto Sans, Noto Serif...) is downloaded once into
// engine/.cache/fonts and served to the page from there, so renders work offline and never wait on the network.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./browser.mjs";

export const FONT_CACHE = process.env.VS_FONT_CACHE || path.join(ROOT, "engine", ".cache", "fonts");
// a current desktop Chrome user agent makes the API answer with woff2 files split by unicode subset
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const keyOf = (family, style, weights) => `${slug(family)}-${style}-${[...weights].sort().join("_")}`;

function parseCss(css) {
  const faces = [];
  const re = /\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;
  for (let m; (m = re.exec(css)); ) {
    const body = m[2];
    const get = (p) => body.match(new RegExp(`${p}:\\s*([^;]+);`))?.[1].trim();
    const url = body.match(/url\(([^)]+)\)/)?.[1].replace(/['"]/g, "");
    if (!url) continue;
    faces.push({ subset: m[1], family: get("font-family").replace(/['"]/g, ""), style: get("font-style"), weight: get("font-weight"), unicodeRange: get("unicode-range"), remote: url });
  }
  return faces;
}

/**
 * Returns the faces of `family` for the given weights and subsets, downloading them on first use.
 * Each face: { family, style, weight, unicodeRange, subset, file } where file is in FONT_CACHE.
 */
export async function ensureFamily(family, { style = "normal", weights = ["400"], subsets = ["latin"] } = {}) {
  const dir = path.join(FONT_CACHE, slug(family));
  const index = path.join(dir, `${keyOf(family, style, weights)}.json`);
  let faces;
  if (fs.existsSync(index)) faces = JSON.parse(fs.readFileSync(index, "utf8"));
  else {
    const ital = style === "italic" ? 1 : 0;
    const axis = [...weights].sort((a, b) => a - b).map((w) => `${ital},${w}`).join(";");
    const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:ital,wght@${axis}&display=block`;
    let css;
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      css = await r.text();
    } catch (e) {
      throw new Error(`The font "${family}" is not in the local cache (${dir}) and could not be downloaded (${e.message}). Connect to the internet once, or copy the cache from another PC.`);
    }
    faces = parseCss(css);
    if (!faces.length) throw new Error(`The font "${family}" was not found on Google Fonts.`);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of faces) {
      const file = crypto.createHash("sha1").update(f.remote).digest("hex").slice(0, 16) + ".woff2";
      const dest = path.join(dir, file);
      if (!fs.existsSync(dest)) {
        const r = await fetch(f.remote);
        if (!r.ok) throw new Error(`Downloading a file of the font "${family}" failed (HTTP ${r.status}).`);
        fs.writeFileSync(dest + ".part", Buffer.from(await r.arrayBuffer()));
        fs.renameSync(dest + ".part", dest);
      }
      f.file = path.join(slug(family), file);
      delete f.remote;
    }
    fs.writeFileSync(index, JSON.stringify(faces, null, 1));
  }
  const want = new Set(subsets);
  const picked = faces.filter((f) => want.has(f.subset));
  if (!picked.length) throw new Error(`The font "${family}" has none of the subsets ${subsets.join(", ")} (has: ${[...new Set(faces.map((f) => f.subset))].join(", ")}).`);
  return picked;
}
