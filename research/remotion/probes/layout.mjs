// Mirror of the FrameCode layout contract in research/remotion/fixtures/FrameCode.tsx (keep in sync).
export const CELL = 20;
export const X0 = 40;
export const ROW_Y0 = 30;
export const ROW_H = 34;
export const BITS = 13;
export const OFFSET = 1000;
// Mirror of Media.tsx tile grid.
export const TILE_W = 400;
export const tilePos = (i) => ({ left: 20 + (i % 3) * 420, top: 300 + Math.floor(i / 3) * 245 });
