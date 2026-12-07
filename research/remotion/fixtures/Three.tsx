import React, { useEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";

// FX-GFX-02: WebGL through three.js, gated by delayRender until the renderer and texture exist.
export const ThreeFixture: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [handle] = useState(() => delayRender("three init"));
  const state = useRef<{ r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; mesh: THREE.Mesh } | null>(null);

  useEffect(() => {
    const r = new THREE.WebGLRenderer({ canvas: canvas.current!, antialias: true, preserveDrawingBuffer: true });
    r.setSize(width, height, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#101820");
    const cam = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    cam.position.set(0, 1.2, 5);
    cam.lookAt(0, 0, 0);
    const tex = document.createElement("canvas");
    tex.width = tex.height = 256;
    const g = tex.getContext("2d")!;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? "#f4a261" : "#2a9d8f"; g.fillRect(x * 32, y * 32, 32, 32); }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(tex), roughness: 0.4 }));
    scene.add(mesh);
    scene.add(new THREE.AmbientLight(0xffffff, 0.4));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(3, 4, 5);
    scene.add(light);
    state.current = { r, scene, cam, mesh };
    continueRender(handle);
    return () => r.dispose();
  }, [handle, width, height]);

  useEffect(() => {
    const s = state.current;
    if (!s) return;
    s.mesh.rotation.set(frame * 0.03, frame * 0.05, 0);
    s.r.render(s.scene, s.cam);
  });

  return (
    <AbsoluteFill>
      <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
