import { loadFont as loadSans } from "@remotion/google-fonts/IBMPlexSans";
import { loadFont as loadMono } from "@remotion/google-fonts/IBMPlexMono";

const sans = loadSans("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
const mono = loadMono("normal", {
  weights: ["500", "600"],
  subsets: ["latin"],
});

export const FONT_SANS = sans.fontFamily;
export const FONT_MONO = mono.fontFamily;

// Presentation palette from BRAND_GUIDE.md
export const C = {
  cream: "#FFF8F1",
  cream2: "#FFF1E4",
  cream3: "#F7E2D2",
  paper: "#FFFDF9",
  night: "#090316",
  panel: "#18083D",
  panel2: "#22104F",
  ink: "#1C1538",
  soft: "#443A69",
  muted: "#7C7099",
  hair: "#ECDDD4",
  orange: "#FF6A1F",
  orangeLight: "#FF8C4A",
  orangeDeep: "#E85B18",
  violet: "#8D78F6",
  navy: "#0F2540",
  navy2: "#16365C",
  red: "#D9534F",
  redBg: "#FDEEEE",
  green: "#0F9D6B",
  greenBg: "#E9FBF3",
} as const;

export const FPS = 30;
export const TRANSITION_FRAMES = 15;
