import { loadFont } from "@remotion/google-fonts/Inter";

const inter = loadFont("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin"] });
export const FONT = inter.fontFamily;

export type Theme = {
  bg: string;
  bg2: string;
  panel: string;
  ink: string;
  soft: string;
  muted: string;
  hair: string;
  accent: string;
  accent2: string;
  onAccent: string;
  shadow: string;
};

export const THEMES: Record<string, Theme> = {
  "warm-light": {
    bg: "#FFF8F1",
    bg2: "#FFEDDC",
    panel: "#FFFFFF",
    ink: "#1C1538",
    soft: "#443A69",
    muted: "#7C7099",
    hair: "#ECDDD4",
    accent: "#FF6A1F",
    accent2: "#8D78F6",
    onAccent: "#FFFFFF",
    shadow: "rgba(60,30,10,0.16)",
  },
  night: {
    bg: "#0B0620",
    bg2: "#1A0F45",
    panel: "#1D1250",
    ink: "#F6F3FF",
    soft: "#CFC7F2",
    muted: "#9A90C8",
    hair: "#34296B",
    accent: "#FF8C4A",
    accent2: "#8D78F6",
    onAccent: "#1A0B05",
    shadow: "rgba(0,0,0,0.45)",
  },
  "clean-blue": {
    bg: "#F5F9FD",
    bg2: "#E4EEF9",
    panel: "#FFFFFF",
    ink: "#0F2540",
    soft: "#34506E",
    muted: "#6B829B",
    hair: "#D5E1EE",
    accent: "#2563EB",
    accent2: "#06B6D4",
    onAccent: "#FFFFFF",
    shadow: "rgba(15,37,64,0.16)",
  },
};
