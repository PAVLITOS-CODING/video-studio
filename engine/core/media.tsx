// Pictures, frame-exact video footage, files from the public folder, and local font loading.
// Footage frames are decoded by the host with FFmpeg (never by a browser <video>), see research/remotion/specs/media.md.
import React, { useLayoutEffect, useRef } from "react";
import { useFrame, useVideo } from "./clock";
import { abort, resume, wait } from "./ready";

/** URL of a file in the render's public folder. Each path segment is URL-encoded (spaces, #, Greek letters). */
export function asset(name: string): string {
  if (/^(https?:|data:|blob:)/.test(name)) return name;
  return "/public/" + name.replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/");
}

type ImgProps = React.ImgHTMLAttributes<HTMLImageElement> & { maxRetries?: number; waitTimeoutMs?: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Loads `src` into `img`, retrying with a doubling pause (1 s, 2 s, ...), then decodes it. */
async function loadInto(img: HTMLImageElement, src: string, retries: number): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`could not load the picture ${src}`));
        img.src = attempt ? `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}` : src;
        if (img.complete && img.naturalWidth) resolve();
      });
      await img.decode().catch(() => {});
      return;
    } catch (e) {
      if (attempt >= retries) throw e;
      console.warn(`picture ${src} failed to load, trying again in ${1000 * 2 ** attempt} ms`);
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/** An image the frame waits for. A picture that cannot be loaded fails the render (unless onError is given). */
export const Picture = React.forwardRef<HTMLImageElement, ImgProps>(({ src, maxRetries = 2, waitTimeoutMs, onError, onLoad, ...rest }, fwd) => {
  const ref = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    const img = ref.current;
    if (!img || !src) return;
    let alive = true;
    const id = wait(`picture ${src}`, { timeoutMs: waitTimeoutMs });
    loadInto(img, src, maxRetries)
      .then(() => alive && onLoad?.({} as React.SyntheticEvent<HTMLImageElement>))
      .catch((e) => {
        if (!alive) return;
        if (onError) onError({} as React.SyntheticEvent<HTMLImageElement>);
        else abort(e);
      })
      .finally(() => resume(id));
    return () => {
      alive = false;
      resume(id);
    };
  }, [src]);
  return (
    <img
      {...rest}
      ref={(el) => {
        ref.current = el;
        if (typeof fwd === "function") fwd(el);
        else if (fwd) fwd.current = el;
      }}
    />
  );
});
Picture.displayName = "Picture";

export type FootageProps = Omit<ImgProps, "src"> & {
  src: string;
  /** frames of the video's own timeline (in composition frames) skipped at the start */
  skip?: number;
  /** speed (2 = twice as fast) */
  rate?: number;
  /** keep the alpha channel (PNG frames instead of JPEG) */
  transparent?: boolean;
  muted?: boolean;
  volume?: number | ((frame: number) => number);
};

/**
 * Frame-exact video. Shows source frame floor((skip + frame × rate) / fps × sourceFps), holding the last frame after
 * the end. The host decodes the frame; this element only shows it as a picture.
 */
export const Footage: React.FC<FootageProps> = ({ src, skip = 0, rate = 1, transparent = false, muted: _m, volume: _v, ...rest }) => {
  const frame = useFrame();
  const { fps } = useVideo();
  const at = skip + frame * rate;
  const url = `/__engine/video?src=${encodeURIComponent(src)}&n=${at}&fps=${fps}${transparent ? "&alpha=1" : ""}`;
  return <Picture src={url} maxRetries={0} {...rest} />;
};

// ------------------------------------------------------------------------------------------------ fonts

type FaceInfo = { family: string; style: string; weight: string; unicodeRange?: string; url: string };

/**
 * Loads a font family from the host's local font cache (the host fetches and caches it once).
 * Every requested weight and subset is loaded before the first frame is captured.
 */
export function loadFamily(family: string, opts: { style?: string; weights?: string[]; subsets?: string[] } = {}): { fontFamily: string } {
  if (typeof document === "undefined") return { fontFamily: family };
  const style = opts.style ?? "normal";
  const q = new URLSearchParams({ family, style, weights: (opts.weights ?? ["400"]).join(","), subsets: (opts.subsets ?? ["latin"]).join(",") });
  const id = wait(`font ${family}`, { timeoutMs: 60000 });
  fetch(`/__engine/fonts?${q}`)
    .then(async (r) => {
      if (!r.ok) throw new Error(`font ${family}: ${await r.text()}`);
      return (await r.json()) as FaceInfo[];
    })
    .then((faces) =>
      Promise.all(
        faces.map((f) => {
          const face = new FontFace(f.family, `url(${f.url}) format("woff2")`, { style: f.style, weight: f.weight, unicodeRange: f.unicodeRange, display: "block" });
          document.fonts.add(face);
          return face.load();
        }),
      ),
    )
    .then(() => resume(id))
    .catch((e) => abort(e));
  return { fontFamily: family };
}
