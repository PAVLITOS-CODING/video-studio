import React from "react";
import { AbsoluteFill, Audio, Html5Video, Img, interpolate, OffthreadVideo, Sequence, staticFile } from "remotion";
import { FrameCode } from "./FrameCode";
import { Probe, ProbeRoot } from "./Probe";
import { TILE_W, TILE_H, tilePos } from "./Media";

// FX-MEDIA-04 (EXP-AUDIO-01): three tones with known frequencies (made by make-media.mjs) so each track can be
// measured separately in the mixed output (Goertzel per 1/30 s window).
//   tone440: from 0, volume ramps 0→1 over frames 0..30 (callback)
//   tone660: inside Sequence from=30, volume 0.5, trimBefore=15 (starts 0.5 s into the file)
//   tone880: from 0, playbackRate 2 (pitch? speed?), muted after frame 60 via Sequence durationInFrames=60
export const AudioFixture: React.FC = () => (
  <ProbeRoot>
    <Probe fx="FxAudio" label="root" />
    <Audio src={staticFile("tone440.wav")} volume={(f) => interpolate(f, [0, 30], [0, 1], { extrapolateRight: "clamp" })} />
    <Sequence from={30}>
      <Audio src={staticFile("tone660.wav")} volume={0.5} trimBefore={15} />
    </Sequence>
    <Sequence durationInFrames={60}>
      <Audio src={staticFile("tone880.wav")} playbackRate={2} volume={0.6} />
    </Sequence>
  </ProbeRoot>
);

// FX-GFX-02 (EXP-ALPHA-01): transparent background; red disc at 50 % alpha over nothing; opaque blue square.
export const AlphaFixture: React.FC = () => (
  <AbsoluteFill>
    <div style={{ position: "absolute", left: 20, top: 20, width: 120, height: 120, borderRadius: 60, background: "rgba(255,0,0,0.5)" }} />
    <div style={{ position: "absolute", left: 180, top: 40, width: 100, height: 100, background: "#0000ff" }} />
  </AbsoluteFill>
);

// FX-MEDIA-03 (EXP-MEDIA-02): Html5Video accuracy, OffthreadVideo trimBefore + playbackRate, 25 fps + trimBefore,
// staticFile with special characters, Img with a URL that needs encoding.
export const Media2Fixture: React.FC = () => (
  <ProbeRoot>
    <FrameCode row={0} value={0} />
    <div style={{ position: "absolute", ...tilePos(0), width: TILE_W, height: TILE_H, overflow: "hidden" }}>
      <Html5Video src={staticFile("counter30.mp4")} style={{ width: "100%", height: "100%" }} muted />
    </div>
    <div style={{ position: "absolute", ...tilePos(1), width: TILE_W, height: TILE_H, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile("counter30.mp4")} trimBefore={10} playbackRate={2} style={{ width: "100%", height: "100%" }} muted />
    </div>
    <div style={{ position: "absolute", ...tilePos(2), width: TILE_W, height: TILE_H, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile("counter25.mp4")} trimBefore={10} style={{ width: "100%", height: "100%" }} muted />
    </div>
    <div style={{ position: "absolute", ...tilePos(3), width: TILE_W, height: TILE_H, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile("counter30.mp4")} playbackRate={0.5} style={{ width: "100%", height: "100%" }} muted />
    </div>
    <div style={{ position: "absolute", ...tilePos(4), width: TILE_W, height: TILE_H, overflow: "hidden" }}>
      <Img src={staticFile("test card #1 Ελλάδα.png")} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </div>
  </ProbeRoot>
);
