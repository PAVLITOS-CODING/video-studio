import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { FrameCode } from "./FrameCode";

// FX-MEDIA-01. Five video tiles show source videos whose frames carry their own index as a barcode
// (made by research/remotion/probes/make-media.mjs). Reading the barcode in each tile tells us which
// source frame was shown at each composition frame.
// Tile grid: 3 columns x 2 rows, each 400x225 at (20 + col*420, 300 + row*245).
//   T0 counter30 plain | T1 counter30 trimBefore=10 | T2 counter30 playbackRate=2
//   T3 counter25 (25 fps source) plain | T4 counter30 inside Sequence from=15 | T5 Img test-card (objectFit cover)
// Row 0 of the FrameCode strip carries the composition frame.
export const TILE_W = 400;
export const TILE_H = 225;
export const tilePos = (i: number) => ({ left: 20 + (i % 3) * 420, top: 300 + Math.floor(i / 3) * 245 });

const Tile: React.FC<{ i: number; children: React.ReactNode }> = ({ i, children }) => (
  <div style={{ position: "absolute", ...tilePos(i), width: TILE_W, height: TILE_H, overflow: "hidden", background: "#303030" }}>{children}</div>
);
const fill: React.CSSProperties = { width: "100%", height: "100%" };

export const MediaFixture: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "#808080" }}>
      <FrameCode row={0} value={frame} />
      <Tile i={0}><OffthreadVideo src={staticFile("counter30.mp4")} style={fill} muted /></Tile>
      <Tile i={1}><OffthreadVideo src={staticFile("counter30.mp4")} trimBefore={10} style={fill} muted /></Tile>
      <Tile i={2}><OffthreadVideo src={staticFile("counter30.mp4")} playbackRate={2} style={fill} muted /></Tile>
      <Tile i={3}><OffthreadVideo src={staticFile("counter25.mp4")} style={fill} muted /></Tile>
      <Tile i={4}>
        <Sequence from={15} layout="none">
          <OffthreadVideo src={staticFile("counter30.mp4")} style={fill} muted />
        </Sequence>
      </Tile>
      <Tile i={5}><Img src={staticFile("test-card.png")} style={{ ...fill, objectFit: "cover" }} /></Tile>
    </AbsoluteFill>
  );
};
