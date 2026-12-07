// Props that the Studio CLI (studio/cli.mjs) computes from a job's video.json and hands to <StudioVideo>.
// The validator + timeline builder live in studio/lib/*.mjs; keep both sides in sync.

export type SceneType =
  | "title"
  | "section"
  | "bullets"
  | "image"
  | "animate"
  | "clip"
  | "logos3d"
  | "stat"
  | "steps"
  | "compare"
  | "quote"
  | "cta"
  | "checklist"
  | "notifications"
  | "toggles"
  | "graph"
  | "word"
  | "countdown"
  | "product";

export type CaptionChunk = { text: string; from: number; to: number }; // frames, relative to scene start

export type SceneProps = {
  id: string;
  type: SceneType;
  startFrame: number;
  durationFrames: number;
  leadFrames: number; // silence before the voice starts
  voiceFrames: number; // length of the narration (0 = silent scene)
  caption: CaptionChunk[];

  eyebrow?: string;
  title?: string;
  subtitle?: string;
  items?: string[];
  // image
  image?: string; // path inside the job's assets folder (served with staticFile)
  imageW?: number;
  imageH?: number;
  label?: string;
  ring?: [number, number, number, number]; // x, y, w, h in percent of the image
  // animate: a clip (or, in the storyboard preview, one still) made by studio/lib/animate.mjs
  clip?: string; // path inside the job's assets folder
  poster?: string;
  effect?: string;
  direction?: string;
  // logos3d: the pieces of a logo (cut out by studio/lib/logos3d.mjs), their boxes in px inside a piecesW x piecesH logo
  pieces?: { src: string; x: number; y: number; w: number; h: number }[];
  pieceMode?: "letters" | "whole" | "sign";
  plate?: string; // sign mode: the photo with the lettering removed (the clean wall), path inside the job's assets folder // how the logo is split: letter by letter, or kept as one piece
  logoBg?: string; // the logo picture's own plain background colour (hex), if it had one
  logoLum?: number; // 0 (dark logo) to 1 (light logo)
  piecesW?: number;
  piecesH?: number;
  // clip: an uploaded video (muted), played from videoStart seconds for videoFrames frames, then held
  video?: string; // path inside the job's assets folder
  videoStart?: number;
  videoFrames?: number;
  // stat
  value?: string;
  note?: string;
  // steps
  steps?: { title: string; text?: string }[];
  // compare
  left?: { title: string; items: string[] };
  right?: { title: string; items: string[] };
  // quote
  text?: string;
  author?: string;
  // cta
  button?: string;
  url?: string;
  // notifications: the sender shown on every banner (default: the brand name)
  app?: string;
  // graph: the number the line starts and ends at, as text ("12K", "59%")
  from?: string;
  to?: string;
  // word: the big word and how it arrives
  word?: string;
  style?: "slam" | "strike" | "confetti" | "neon" | "stamp";
  // countdown: the number it counts down from
  count?: number;
  // product: one product photo in 3D (cut out, depth and normal maps made by studio/lib/product.mjs)
  product?: { src: string; depth: string; normal: string; w: number; h: number; relief?: number; color?: string; lum?: number };
  move?: "orbit" | "push" | "rise" | "float";
};

export type StudioProps = {
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  theme: "warm-light" | "night" | "clean-blue" | "tsavalos";
  accent?: string;
  brand: { name?: string; logo?: string; logoW?: number; logoH?: number };
  captions: boolean;
  scenes: SceneProps[];
};

export const DEFAULT_PROPS: StudioProps = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150,
  theme: "warm-light",
  brand: { name: "Your Brand" },
  captions: true,
  scenes: [
    {
      id: "s1",
      type: "title",
      startFrame: 0,
      durationFrames: 150,
      leadFrames: 12,
      voiceFrames: 90,
      caption: [{ text: "Your video starts here.", from: 12, to: 100 }],
      title: "Your video starts here",
      subtitle: "Describe it in the Studio and it appears here",
    },
  ],
};
