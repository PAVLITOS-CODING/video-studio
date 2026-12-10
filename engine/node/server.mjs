// Local HTTP server for one render: the bundle, the public folder, decoded video frames and cached fonts.
// Listens on 127.0.0.1 only, on a free port.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { ensureFamily, FONT_CACHE } from "./fonts.mjs";
import { videoFrames } from "./video.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".avif": "image/avif",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4",
  ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream",
};

/** Resolves a URL path inside `base`, refusing anything that would leave it. */
function inside(base, rel) {
  const p = path.resolve(base, "." + path.sep + rel);
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

function sendFile(res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end(`not found: ${path.basename(file)}`);
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream", "content-length": st.size, "cache-control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
}

export async function startServer({ bundleDir, publicDir }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vs-engine-frames-"));
  const frames = videoFrames(tmp);
  const pub = publicDir ? path.resolve(publicDir) : null;
  const fontRoot = path.resolve(FONT_CACHE);
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, "http://x");
      const p = decodeURIComponent(u.pathname);
      if (p === "/" || p === "/index.html") return sendFile(res, path.join(bundleDir, "index.html"));
      if (p === "/bundle.js") return sendFile(res, path.join(bundleDir, "bundle.js"));
      if (p.startsWith("/public/")) {
        const f = pub && inside(pub, p.slice("/public/".length));
        return f ? sendFile(res, f) : (res.writeHead(404), res.end("no public folder"));
      }
      if (p === "/__engine/video") {
        const src = u.searchParams.get("src") ?? "";
        const local = src.startsWith("/public/") && pub ? inside(pub, decodeURIComponent(src.slice("/public/".length))) : null;
        if (!local) throw Object.assign(new Error(`video source must be a public file: ${src}`), { status: 400 });
        const file = await frames.frameFile(local, Number(u.searchParams.get("n")), Number(u.searchParams.get("fps")), u.searchParams.get("alpha") === "1");
        return sendFile(res, file);
      }
      if (p === "/__engine/fonts") {
        const q = u.searchParams;
        const faces = await ensureFamily(q.get("family"), { style: q.get("style") || "normal", weights: (q.get("weights") || "400").split(","), subsets: (q.get("subsets") || "latin").split(",") });
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(faces.map((f) => ({ family: f.family, style: f.style, weight: f.weight, unicodeRange: f.unicodeRange, url: "/__engine/font/" + f.file.split(path.sep).join("/") }))));
      }
      if (p.startsWith("/__engine/font/")) {
        const f = inside(fontRoot, p.slice("/__engine/font/".length));
        return f ? sendFile(res, f) : (res.writeHead(404), res.end());
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
    } catch (e) {
      res.writeHead(e.status ?? 500, { "content-type": "text/plain" });
      res.end(String(e.message || e));
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    async close() {
      frames.close();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}
