import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import type { BlockProps } from "./blocks";
import { THEMES } from "./theme";
import { useLayout } from "./ui";

/**
 * Two sources:
 *  - a logo picture (pieces on a plain backdrop), or
 *  - sign mode: a PHOTO of a shop sign. The letters are cut out of the photo and the wall behind them is repainted (s.plate),
 *    so the wall is clean until the letters arrive and land exactly where they were photographed.
 *
 * "logos3d": the pieces of a logo (letters, emblem...) fly in from random points on the horizon, circle around
 * on their way, tumble in 3D, and land together exactly as they sit in the picture.
 *
 * Real 3D with three.js (WebGL), drawn once per frame so every frame is the same wherever and whenever it is rendered.
 * Every piece is a thin slab: its picture on the front and a few darker copies behind it for thickness.
 * All the randomness comes from a fixed seed, so a re-render gives the identical video.
 */

const FOV = 32;
const DIST = 12; // camera distance to the logo
const FAR_Z = -85; // where the pieces start, far away at the horizon
const FAR_Z_PHOTO = -52; // the letters of a photographed sign are big, so they start a little closer
const LAYERS = 7;
const HORIZON = 0.16; // horizon height on screen, from the centre (0) to the top (1)

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOut = (p: number) => 1 - Math.pow(1 - p, 1.8);
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

type Plan = {
  sx: number; // start: horizontal screen position on the horizon, -1..1
  sy: number; // start: height jitter around the horizon
  startT: number; // seconds
  landT: number; // seconds
  radius: number; // how wide it circles (fraction of the view height)
  turns: number; // orbit turns around its path
  theta0: number;
  dir: number;
  spin: [number, number, number]; // radians of tumble at the start (0 at landing)
};

/** One flight plan per piece, from a fixed seed. */
function planFlights(n: number, seconds: number): Plan[] {
  const r = rng(20241103);
  const lastLand = Math.max(2.4, seconds - 1.7);
  const spread = Math.min(2.4, 0.3 * Math.max(1, n - 1));
  const order = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
  const rank = new Array<number>(n);
  order.forEach((piece, k) => (rank[piece] = k));
  return Array.from({ length: n }, (_, i) => {
    const land = lastLand - spread + (spread * rank[i]) / Math.max(1, n - 1);
    const start = Math.min(land - 1.6, r() * 0.4);
    const sign = () => (r() < 0.5 ? -1 : 1);
    return {
      sx: (r() * 2 - 1) * 1.08,
      sy: (r() - 0.5) * 0.04,
      startT: Math.max(0, start),
      landT: land,
      radius: 0.5 + r() * 0.55,
      turns: 1.1 + r() * 1.2,
      theta0: r() * Math.PI * 2,
      dir: sign(),
      spin: [sign() * (0.5 + r()) * Math.PI * 2, sign() * (1 + Math.floor(r() * 2)) * Math.PI * 2, sign() * r() * Math.PI * 2],
    };
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const v = m ? parseInt(m[1], 16) : 0x888888;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const toHex = (c: number[]) => "#" + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("");
const lumOf = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/**
 * The backdrop has to keep the logo readable: a logo made for a white page (dark letters) is shown on a light backdrop,
 * a light logo on a dark one. It follows the logo's own background colour when it had one, otherwise how bright the logo is.
 */
function backdrop(s: BlockProps["s"], t: BlockProps["t"], accent: string) {
  let bg = t.bg;
  let bg2 = t.bg2;
  if (s.logoBg) {
    const base = hexToRgb(s.logoBg);
    const a = hexToRgb(accent);
    bg = s.logoBg;
    bg2 = toHex(base.map((c, i) => c * 0.88 + a[i] * 0.12));
  } else if (s.logoLum !== undefined) {
    const th = s.logoLum < 0.5 ? THEMES["warm-light"] : THEMES.night;
    bg = th.bg;
    bg2 = th.bg2;
  }
  const ink = lumOf(bg) > 0.5 ? "#1c1538" : "#f6f3ff";
  return { bg, bg2, ink };
}

type Rig = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  groups: THREE.Group[];
  center: { x: number; y: number }[];
  size: { w: number; h: number }[];
  light: THREE.DirectionalLight;
  dust: THREE.Points | null;
  dustBase: Float32Array;
  horizon: number; // horizon height on screen, from the centre (0) to the top (1)
  k: number; // world units per logo pixel
  yOff: number;
  visH: number;
  visW: number;
  dispose: () => void;
};

export const Logos3DBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const { u, portrait } = useLayout();
  const ref = useRef<HTMLCanvasElement>(null);
  const rig = useRef<Rig | null>(null);
  const [ready, setReady] = useState(false);
  // keep the render waiting until the pictures are loaded and the first frame is drawn
  const [handle] = useState<number | null>(() => (s.pieces?.length ? delayRender("Loading the logo pieces") : null));
  const released = useRef(false);

  const seconds = s.durationFrames / fps;
  const pieces = s.pieces ?? [];
  const plans = useMemo(() => planFlights(pieces.length, seconds), [pieces.length, seconds]);
  const lastLand = plans.reduce((m, p) => Math.max(m, p.landT), 0);
  const hasTitle = Boolean(s.title);
  const photo = Boolean(s.plate);
  const bd = useMemo(() => backdrop(s, t, accent), [s, t, accent]);

  // build the 3D scene once: textures, one slab per piece, lights, background, dust
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !pieces.length) return;
    let cancelled = false;
    const W = s.piecesW ?? 1000;
    const H = s.piecesH ?? 500;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // background: the theme's gradient with a glow along the horizon
    const bgc = document.createElement("canvas");
    bgc.width = 1024;
    bgc.height = Math.round(1024 * (height / width));
    const g = bgc.getContext("2d")!;
    const lin = g.createLinearGradient(0, 0, bgc.width, bgc.height);
    lin.addColorStop(0, bd.bg);
    lin.addColorStop(1, bd.bg2);
    g.fillStyle = lin;
    g.fillRect(0, 0, bgc.width, bgc.height);
    const hy = bgc.height * (0.5 - HORIZON / 2);
    const [ar, ag, ab] = hexToRgb(accent);
    const glow = g.createLinearGradient(0, hy - bgc.height * 0.2, 0, hy + bgc.height * 0.12);
    glow.addColorStop(0, `rgba(${ar},${ag},${ab},0)`);
    glow.addColorStop(0.68, `rgba(${ar},${ag},${ab},0.30)`);
    glow.addColorStop(0.7, `rgba(${ar},${ag},${ab},0.36)`);
    glow.addColorStop(1, `rgba(${ar},${ag},${ab},0)`);
    g.fillStyle = glow;
    g.fillRect(0, hy - bgc.height * 0.2, bgc.width, bgc.height * 0.32);
    const px = g.getImageData(8, Math.round(hy), 1, 1).data;
    const bgTex = new THREE.CanvasTexture(bgc);
    bgTex.colorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = bgTex;
    if (!photo) scene.fog = new THREE.Fog(new THREE.Color(`rgb(${px[0]},${px[1]},${px[2]})`), 35, 230);

    const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 700);
    const visH = 2 * DIST * Math.tan((FOV * Math.PI) / 360);
    const visW = visH * (width / height);
    const yOff = photo ? 0 : hasTitle ? visH * (portrait ? 0.1 : 0.09) : visH * 0.03;
    const k = photo ? Math.min((visW * 0.98) / W, (visH * 0.98) / H) : Math.min((visW * (portrait ? 0.84 : 0.7)) / W, (visH * (hasTitle ? 0.4 : 0.5)) / H);
    // in a photo the pieces come from the skyline: just above the top edge of the sign (about a fifth down the picture)
    const horizon = photo ? (0.31 * H * k) / (visH / 2) : HORIZON;

    scene.add(new THREE.AmbientLight(0xffffff, Math.PI * 0.74));
    const light = new THREE.DirectionalLight(0xffffff, Math.PI * 0.42);
    scene.add(light);

    const loader = new THREE.TextureLoader();
    const groups: THREE.Group[] = [];
    const center: { x: number; y: number }[] = [];
    const size: { w: number; h: number }[] = [];
    let loaded = 0;
    const total = pieces.length + (photo ? 1 : 0);
    const finish = () => {
      if (++loaded !== total || cancelled) return;
      let dust: THREE.Points | null = null;
      const dustBase = new Float32Array(140 * 3);
      if (!photo) {
        // drifting dust gives the depth something to measure against
        const N = 140;
        const rd = rng(7);
        for (let d = 0; d < N; d++) {
          dustBase[d * 3] = (rd() - 0.5) * visW * 3;
          dustBase[d * 3 + 1] = (rd() - 0.35) * visH * 2;
          dustBase[d * 3 + 2] = rd() * 140 - 120;
        }
        const dgeo = new THREE.BufferGeometry();
        dgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        const dc = document.createElement("canvas");
        dc.width = dc.height = 32;
        const dg = dc.getContext("2d")!;
        const rad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
        rad.addColorStop(0, "rgba(255,255,255,1)");
        rad.addColorStop(1, "rgba(255,255,255,0)");
        dg.fillStyle = rad;
        dg.fillRect(0, 0, 32, 32);
        dust = new THREE.Points(
          dgeo,
          new THREE.PointsMaterial({ color: new THREE.Color(accent), size: 0.5, map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }),
        );
        scene.add(dust);
      }
      rig.current = {
        renderer, scene, camera, groups, center, size, light, dust, dustBase, horizon, k, yOff, visH, visW,
        dispose: () => {
          renderer.dispose();
          bgTex.dispose();
        },
      };
      setReady(true);
    };
    if (photo) {
      // the clean wall: always behind everything, whatever the distance of the flying pieces
      loader.load(
        staticFile(s.plate!),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(W * k, H * k), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false, fog: false }));
          plane.renderOrder = -10;
          plane.position.y = yOff;
          scene.add(plane);
          // where the photo does not fill the frame, a darkened, blurred copy of it continues the picture
          const img = tex.image as CanvasImageSource & { width: number; height: number };
          const c = document.createElement("canvas");
          c.width = 512;
          c.height = Math.round(512 * (height / width));
          const cg = c.getContext("2d")!;
          const cover = Math.max(c.width / img.width, c.height / img.height) * 1.2;
          cg.filter = "blur(18px) brightness(0.7)";
          cg.drawImage(img, (c.width - img.width * cover) / 2, (c.height - img.height * cover) / 2, img.width * cover, img.height * cover);
          const t2 = new THREE.CanvasTexture(c);
          t2.colorSpace = THREE.SRGBColorSpace;
          scene.background = t2;
          finish();
        },
        undefined,
        (e) => cancelRender(new Error(`Could not load the photo: ${String(e)}`)),
      );
    }
    const failed = (e: unknown) => cancelRender(new Error(`Could not load a logo piece: ${String(e)}`));
    pieces.forEach((p, i) => {
      loader.load(
        staticFile(p.src),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAniso;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          const w = p.w * k;
          const h = p.h * k;
          const thick = Math.min(0.5, Math.max(0.05, Math.min(w, h) * 0.2));
          const grp = new THREE.Group();
          const geo = new THREE.PlaneGeometry(w, h);
          for (let L = 0; L < LAYERS; L++) {
            const front = L === 0;
            const shade = front ? 1 : 0.34 + 0.2 * (1 - L / LAYERS);
            // photo: unlit, so the landed letter is exactly the photographed pixels; logo: lit, so it catches the sweeping light
            const mat: THREE.Material = photo
              ? new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(shade, shade, shade), transparent: front, alphaTest: front ? 0.02 : 0.5, alphaToCoverage: !front, fog: false })
              : new THREE.MeshStandardMaterial({
                  map: tex,
                  color: new THREE.Color(shade, shade, shade),
                  roughness: front ? 0.34 : 0.7,
                  metalness: 0,
                  alphaTest: 0.5,
                  alphaToCoverage: true,
                  fog: true,
                });
            const m = new THREE.Mesh(geo, mat);
            m.position.z = -(thick * L) / (LAYERS - 1);
            grp.add(m);
          }
          // the front face sits at z = 0 when assembled, the slab goes back from there
          const holder = new THREE.Group();
          holder.add(grp);
          groups[i] = holder;
          center[i] = { x: (p.x + p.w / 2 - W / 2) * k, y: -(p.y + p.h / 2 - H / 2) * k + yOff };
          size[i] = { w, h };
          scene.add(holder);
          finish();
        },
        undefined,
        failed,
      );
    });
    return () => {
      cancelled = true;
      rig.current?.dispose();
      rig.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pieces.length, width, height, photo]);

  // draw this frame
  useLayoutEffect(() => {
    const r = rig.current;
    if (!ready || !r) return;
    const time = frame / fps;
    const { camera, renderer, scene, groups, center, light, dust, dustBase, visH, visW, horizon } = r;

    // camera: starts a little to the side and a little back, settles straight in front of the logo
    const settle = easeInOut(clamp01(time / Math.max(1, lastLand + 0.4)));
    // (a photo only drifts a little, so it fills the frame almost from the start)
    camera.position.set((1 - settle) * (photo ? 0.5 : 1.1), (1 - settle) * (photo ? 0.2 : 0.45) + 0.05, DIST + (1 - settle) * (photo ? 0.5 : 1.6));
    camera.lookAt(0, r.yOff * 0.6, 0);

    // light: from the upper right, sweeping once across the logo after everything has landed
    const sweep = clamp01((time - lastLand - 0.15) / 1.2);
    light.position.set(mix(-8, 8, easeInOut(sweep)), 5, 9);

    plans.forEach((pl, i) => {
      const grp = groups[i];
      if (!grp) return;
      const p = clamp01((time - pl.startT) / Math.max(0.01, pl.landT - pl.startT));
      const e = easeOut(p);
      const fin = center[i];
      const z0 = photo ? FAR_Z_PHOTO : FAR_Z;
      const depthScale = (DIST - z0) / DIST;
      const sx = pl.sx * (visW / 2) * depthScale;
      const sy = (horizon + pl.sy) * (visH / 2) * depthScale;
      // straight path from the horizon to the final spot, plus a loop around that path
      const env = Math.pow(Math.max(0, 4 * e * (1 - e)), 0.85);
      const ang = pl.theta0 + pl.dir * pl.turns * Math.PI * 2 * e;
      const z = mix(z0, 0, e);
      const R = pl.radius * (visH / 2) * ((DIST - z) / DIST) * env;
      grp.position.set(mix(sx, fin.x, e) + Math.cos(ang) * R, mix(sy, fin.y, e) + Math.sin(ang) * R * 0.6, z);
      const rest = Math.pow(1 - e, 1.0);
      grp.rotation.set(pl.spin[0] * rest, pl.spin[1] * rest, pl.spin[2] * rest);
      // a little pulse when it lands
      const q = clamp01((time - pl.landT) / 0.55);
      const pulse = 1 + 0.07 * Math.sin(Math.PI * q) * (1 - q);
      grp.scale.setScalar(pulse);
      grp.visible = time >= pl.startT - 0.001;
      // once it has landed in a photo only the front face is left: exactly the photographed pixels
      if (photo) grp.children[0].children.forEach((m, li) => li > 0 && (m.visible = p < 1));
    });

    // dust drifts towards the camera
    if (dust) {
      const pos = dust.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let d = 0; d < pos.count; d++) {
        pos.setXYZ(d, dustBase[d * 3], dustBase[d * 3 + 1], ((dustBase[d * 3 + 2] + 120 + time * 9) % 140) - 120);
      }
      pos.needsUpdate = true;
    }

    renderer.render(scene, camera);
    if (handle !== null && !released.current) {
      released.current = true;
      continueRender(handle);
    }
  }, [frame, ready, plans, lastLand, fps, handle]);

  if (!pieces.length) {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 36 * u, fontWeight: 600 }}>
        Logo goes here
      </AbsoluteFill>
    );
  }

  const tf = fps * (lastLand + 0.25);
  const tp = interpolate(frame, [tf, tf + 22], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={width} height={height} style={{ width: "100%", height: "100%", display: "block" }} />
      {hasTitle ? (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: (portrait ? 330 : 150) * u }}>
          <div style={{ opacity: tp, transform: `translateY(${(1 - tp) * 18 * u}px)`, color: bd.ink, fontSize: (portrait ? 54 : 52) * u, fontWeight: 700, letterSpacing: -0.5 * u, textAlign: "center", maxWidth: "86%" }}>
            {s.title}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
