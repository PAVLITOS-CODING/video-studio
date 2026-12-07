import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { Heading, type BlockProps } from "./blocks";
import { useLayout } from "./ui";

/**
 * "product": one product photo shown like a studio shot in 3D.
 *
 * studio/lib/product.mjs (product_cut.py) has cut the product out of the photo and estimated how far every point of it
 * stands out (depth.png, Depth Anything V2 Small) and which way it faces (normal.png). Here that becomes:
 *  - a real relief: a finely divided surface pushed forward by the depth, so the camera can move around it a little
 *  - studio lights that move independently of the camera: a softbox strip whose reflection slides over the product,
 *    a key light that gives it shape, and a rim light on its edges in the accent colour
 *  - a contact shadow and a fading reflection on an invisible floor, a soft spot of light behind it, drifting bokeh
 * The colours are the photo's own pixels; the lights only add to them. Drawn once per frame (deterministic).
 */

const FOV = 30;
const DIST = 10;
const REFLECT = 0.22; // the reflection shows this much of the product's height before it has faded out

type Move = "orbit" | "push" | "rise" | "float";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeSine = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(p));

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const v = m ? parseInt(m[1], 16) : 0x888888;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const lumOf = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

const VERT = /* glsl */ `
uniform sampler2D uDepth;
uniform float uRelief;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec3 p = position;
  p.z += texture2D(uDepth, uv).r * uRelief;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uNormal;
uniform mat3 uRot;
uniform float uFlip;
uniform float uAlpha;
uniform float uReflect;
uniform float uFloorY;
uniform float uFade;
uniform vec3 uKey;
uniform float uShade;
uniform float uSweep;
uniform float uSweepW;
uniform float uSweepAmt;
uniform vec3 uSweepColor;
uniform vec3 uRimDir;
uniform vec3 uRimColor;
uniform float uRimAmt;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.004) discard;
  vec3 n = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
  n.y *= uFlip;
  n = normalize(uRot * n);
  vec3 V = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, V), 0.0);
  // key light: gives the flat photo its shape, but never strays far from the photo's own colours
  float dif = max(dot(n, normalize(uKey)), 0.0);
  float shade = mix(1.0, 0.8 + 0.3 * dif, uShade);
  // softbox: a tall strip of light; what the surface reflects of it slides over the product as the strip moves
  vec3 R = reflect(-V, n);
  float band = exp(-pow((R.x - uSweep) / uSweepW, 2.0)) * smoothstep(-0.7, 0.3, R.y);
  float fres = 0.3 + 0.7 * pow(1.0 - facing, 2.0);
  // rim: edges turned towards the rim light glow in the accent colour
  float rim = pow(1.0 - facing, 2.5) * max(dot(n, normalize(uRimDir)), 0.0);
  vec3 col = c.rgb * shade + uSweepColor * band * fres * uSweepAmt + uRimColor * rim * uRimAmt;
  float a = c.a * uAlpha;
  if (uReflect > 0.5) {
    float below = uFloorY - vWorld.y;
    a *= (1.0 - smoothstep(0.0, uFade, below)) * 0.3;
    col *= 0.9;
  }
  gl_FragColor = vec4(col, a);
}`;

/** A soft round spot of light (or shadow) as a texture. */
function radial(stops: [number, string][], size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) r.addColorStop(o, col);
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

type Rig = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  product: THREE.Mesh;
  mirror: THREE.Mesh;
  shadow: THREE.Mesh;
  bokeh: THREE.Points;
  bokehBase: Float32Array;
  uniforms: Record<string, THREE.IUniform>;
  mirrorUniforms: Record<string, THREE.IUniform>;
  box: { cx: number; cy: number; w: number; h: number; floor: number; relief: number };
  dispose: () => void;
};

export const ProductBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const { u, portrait } = useLayout();
  const ref = useRef<HTMLCanvasElement>(null);
  const rig = useRef<Rig | null>(null);
  const [ready, setReady] = useState(false);
  const p = s.product;
  const [handle] = useState<number | null>(() => (p ? delayRender("Loading the product photo") : null));
  const released = useRef(false);
  const hasTitle = Boolean(s.title);
  const move: Move = (s.move as Move) ?? "orbit";
  const darkBg = lumOf(t.bg) < 0.5;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !p) return;
    let cancelled = false;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the photo's colours go to the screen untouched
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 200);
    const visH = 2 * DIST * Math.tan((FOV * Math.PI) / 360);
    const visW = visH * (width / height);

    // where the product goes: centred, or on the right with the title on the left (landscape), or above the title (portrait)
    const area = portrait
      ? hasTitle ? { w: 0.8, h: 0.6, x: 0, y: 0.1 } : { w: 0.84, h: 0.72, x: 0, y: 0.03 }
      : hasTitle ? { w: 0.42, h: 0.72, x: 0.2, y: 0.02 } : { w: 0.62, h: 0.76, x: 0, y: 0 };
    const k = Math.min((area.w * visW) / p.w, (area.h * visH) / (p.h * (1 + REFLECT)));
    const w = p.w * k;
    const h = p.h * k;
    const cx = area.x * visW;
    const cy = area.y * visH + (h * REFLECT) / 2; // product and its reflection together sit in the area
    const floor = cy - h / 2;
    const relief = (p.relief ?? 0.11) * Math.max(w, h);
    const box = { cx, cy, w, h, floor, relief };
    // the camera always aims at the product; a lens shift keeps it where the layout wants it on screen (beside or above the title)
    camera.setViewOffset(width, height, -(cx / visW) * width, (cy / visH) * height, width, height);

    const loader = new THREE.TextureLoader();
    const load = (src: string) =>
      new Promise<THREE.Texture>((resolve, reject) =>
        loader.load(staticFile(src), (tex) => {
          tex.colorSpace = THREE.NoColorSpace;
          tex.anisotropy = maxAniso;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          resolve(tex);
        }, undefined, reject),
      );

    const disposables: { dispose: () => void }[] = [renderer];
    Promise.all([load(p.src), load(p.depth), load(p.normal)])
      .then(([map, depth, normal]) => {
        if (cancelled) return;
        disposables.push(map, depth, normal);
        const segs = 260;
        const geo = new THREE.PlaneGeometry(w, h, p.w >= p.h ? segs : Math.round((segs * p.w) / p.h), p.h > p.w ? segs : Math.round((segs * p.h) / p.w));
        disposables.push(geo);
        const accentRgb = new THREE.Color(accent);
        const makeUniforms = (reflect: boolean): Record<string, THREE.IUniform> => ({
          uMap: { value: map },
          uDepth: { value: depth },
          uNormal: { value: normal },
          uRelief: { value: relief },
          uRot: { value: new THREE.Matrix3() },
          uFlip: { value: reflect ? -1 : 1 },
          uAlpha: { value: 0 },
          uReflect: { value: reflect ? 1 : 0 },
          uFloorY: { value: floor },
          uFade: { value: h * REFLECT },
          uKey: { value: new THREE.Vector3(-0.5, 0.65, 0.8) },
          uShade: { value: 0.75 },
          uSweep: { value: -2 },
          uSweepW: { value: 0.13 },
          uSweepAmt: { value: darkBg ? 0.56 : 0.42 },
          uSweepColor: { value: new THREE.Color(1, 0.98, 0.95) },
          uRimDir: { value: new THREE.Vector3(0.85, 0.35, -0.25) },
          uRimColor: { value: accentRgb },
          uRimAmt: { value: darkBg ? 0.75 : 0.45 },
        });
        const uniforms = makeUniforms(false);
        const mirrorUniforms = makeUniforms(true);
        const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true });
        const mirrorMat = new THREE.ShaderMaterial({ uniforms: mirrorUniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
        disposables.push(mat, mirrorMat);
        const product = new THREE.Mesh(geo, mat);
        product.renderOrder = 3;
        const mirror = new THREE.Mesh(geo, mirrorMat);
        mirror.scale.y = -1;
        mirror.renderOrder = 2;

        // a soft pool of light on the floor and a spot behind the product: the "studio"
        const [ar, ag, ab] = hexToRgb(accent);
        const poolTex = radial(darkBg
          ? [[0, "rgba(255,255,255,0.16)"], [0.45, `rgba(${ar},${ag},${ab},0.08)`], [1, "rgba(255,255,255,0)"]]
          : [[0, `rgba(${ar},${ag},${ab},0.13)`], [0.5, `rgba(${ar},${ag},${ab},0.05)`], [1, `rgba(${ar},${ag},${ab},0)`]]);
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(w * 3.4, w * 2.2), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(cx, floor - 0.002, relief * 0.4);
        pool.renderOrder = 0;
        const spotTex = radial(darkBg
          ? [[0, `rgba(${ar},${ag},${ab},0.34)`], [0.35, `rgba(${ar},${ag},${ab},0.12)`], [1, `rgba(${ar},${ag},${ab},0)`]]
          : [[0, "rgba(255,255,255,0.75)"], [0.4, "rgba(255,255,255,0.28)"], [1, "rgba(255,255,255,0)"]]);
        const spotSize = Math.max(w, h) * 2.3;
        const spot = new THREE.Mesh(new THREE.PlaneGeometry(spotSize, spotSize), new THREE.MeshBasicMaterial({ map: spotTex, transparent: true, depthWrite: false }));
        spot.position.set(cx, cy + h * 0.08, -h * 0.9);
        spot.renderOrder = -1;
        // contact shadow: dark right under the product, soft further out
        const shadowTex = radial([[0, "rgba(0,0,0,0.55)"], [0.35, "rgba(0,0,0,0.3)"], [1, "rgba(0,0,0,0)"]]);
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.15, relief * 2.6 + w * 0.12), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: darkBg ? 0.9 : 0.6 }));
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(cx, floor + 0.001, relief * 0.35);
        shadow.renderOrder = 1;
        disposables.push(poolTex, spotTex, shadowTex);

        // bokeh: soft out-of-focus dots at different distances, so every camera move shows depth
        const N = 46;
        const bokehBase = new Float32Array(N * 3);
        let seed = 9;
        const rnd = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        for (let i = 0; i < N; i++) {
          bokehBase[i * 3] = (rnd() - 0.5) * visW * 2.2;
          bokehBase[i * 3 + 1] = (rnd() - 0.5) * visH * 1.8;
          bokehBase[i * 3 + 2] = -3 - rnd() * 9;
        }
        const bgeo = new THREE.BufferGeometry();
        bgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        const dotTex = radial([[0, "rgba(255,255,255,0.9)"], [0.55, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]], 64);
        const bokeh = new THREE.Points(bgeo, new THREE.PointsMaterial({ color: new THREE.Color(darkBg ? accent : t.accent2), size: 0.42, map: dotTex, transparent: true, opacity: darkBg ? 0.4 : 0.28, depthWrite: false, sizeAttenuation: true }));
        bokeh.renderOrder = -2;
        disposables.push(bgeo, dotTex);

        scene.add(bokeh, spot, pool, shadow, mirror, product);
        rig.current = { renderer, scene, camera, product, mirror, shadow, bokeh, bokehBase, uniforms, mirrorUniforms, box, dispose: () => disposables.forEach((d) => d.dispose()) };
        setReady(true);
      })
      .catch((e) => cancelRender(new Error(`Could not load the product pictures: ${String(e)}`)));
    return () => {
      cancelled = true;
      rig.current?.dispose();
      rig.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.src, width, height, hasTitle, portrait, accent, darkBg]);

  // draw this frame
  useLayoutEffect(() => {
    const r = rig.current;
    if (!ready || !r) return;
    const T = Math.max(1, s.durationFrames / fps);
    const time = frame / fps;
    const q = clamp01(time / T);
    const { camera, product, mirror, shadow, bokeh, bokehBase, uniforms, mirrorUniforms, box } = r;
    const { cx, cy, h, floor, relief } = box;

    // the product arrives: fades in while it settles onto the floor
    const enter = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 26 });
    const lift = (1 - enter) * h * 0.05;
    let rotY = 0;
    let bob = 0;
    if (move === "float") {
      rotY = Math.sin(time * 0.9) * 0.1;
      bob = Math.sin(time * 1.3) * h * 0.012;
    }
    product.position.set(cx, cy + lift + bob, 0);
    product.rotation.set(0, rotY, 0);
    mirror.position.set(cx, 2 * floor - (cy + lift + bob), 0);
    mirror.rotation.set(0, rotY, 0);
    const rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(product.rotation));
    (uniforms.uRot.value as THREE.Matrix3).copy(rot);
    (mirrorUniforms.uRot.value as THREE.Matrix3).copy(rot);
    shadow.scale.setScalar(1 - (lift + bob) / (h * 0.25));
    (shadow.material as THREE.MeshBasicMaterial).opacity = (darkBg ? 0.9 : 0.6) * enter;
    uniforms.uAlpha.value = enter;
    mirrorUniforms.uAlpha.value = enter;

    // camera: one slow, continuous move for the whole scene
    const e = easeSine(q);
    const target = new THREE.Vector3(cx, floor + h * 0.5, relief * 0.35);
    let yaw = 0;
    let dist = DIST;
    let up = 0;
    if (move === "orbit") {
      yaw = mix(-0.2, 0.2, e);
      dist = DIST * mix(1.04, 0.95, e);
      up = h * 0.1;
    } else if (move === "push") {
      yaw = mix(0.07, -0.03, e);
      dist = DIST * mix(1.16, 0.88, e);
      up = mix(h * 0.18, h * 0.04, e);
    } else if (move === "rise") {
      yaw = mix(-0.05, 0.05, e);
      dist = DIST * mix(1.02, 0.96, e);
      up = mix(-h * 0.42, h * 0.14, easeInOut(q));
    } else {
      yaw = Math.sin(time * 0.35) * 0.05;
      dist = DIST * mix(1.0, 0.97, e);
      up = h * 0.06;
    }
    camera.position.set(target.x + Math.sin(yaw) * dist, target.y + up, target.z + Math.cos(yaw) * dist);
    camera.lookAt(target);

    // lights: the key light turns slowly; the softbox strip crosses once in the middle of the scene
    (uniforms.uKey.value as THREE.Vector3).set(mix(-0.7, 0.2, e), 0.65, 0.8);
    (mirrorUniforms.uKey.value as THREE.Vector3).copy(uniforms.uKey.value as THREE.Vector3);
    const sweep = mix(-1.4, 1.4, easeInOut(clamp01((q - 0.18) / 0.6)));
    uniforms.uSweep.value = sweep;
    mirrorUniforms.uSweep.value = sweep;

    // bokeh drifts slowly upwards
    const pos = bokeh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const span = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) * 1.8;
    for (let i = 0; i < pos.count; i++) {
      const y = bokehBase[i * 3 + 1] + time * 0.18;
      pos.setXYZ(i, bokehBase[i * 3] + cx * 0.3, (((y + span / 2) % span) + span) % span - span / 2, bokehBase[i * 3 + 2]);
    }
    pos.needsUpdate = true;
    (bokeh.material as THREE.PointsMaterial).opacity = (darkBg ? 0.4 : 0.28) * enter;

    r.renderer.render(r.scene, camera);
    if (handle !== null && !released.current) {
      released.current = true;
      continueRender(handle);
    }
  }, [frame, ready, fps, s.durationFrames, move, darkBg, handle]);

  if (!p) {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 36 * u, fontWeight: 600 }}>
        Product photo goes here
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill>
      <canvas ref={ref} width={width} height={height} style={{ width: "100%", height: "100%", display: "block" }} />
      {hasTitle ? (
        portrait ? (
          <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", padding: `0 ${72 * u}px ${330 * u}px`, textAlign: "center" }}>
            <Heading s={s} t={t} accent={accent} size={66} delay={10} />
          </AbsoluteFill>
        ) : (
          <AbsoluteFill style={{ justifyContent: "center", padding: `0 0 ${60 * u}px ${140 * u}px` }}>
            <div style={{ maxWidth: "40%" }}>
              <Heading s={s} t={t} accent={accent} size={68} delay={10} />
            </div>
          </AbsoluteFill>
        )
      ) : null}
    </AbsoluteFill>
  );
};
