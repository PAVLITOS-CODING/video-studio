import { loadFont } from "@remotion/google-fonts/Inter";
import { loadFont as loadNotoSans } from "@remotion/google-fonts/NotoSans";
import { loadFont as loadNotoSerif } from "@remotion/google-fonts/NotoSerif";

const inter = loadFont("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin", "greek"] });
// Greek + Latin faces, used by the "tsavalos" theme (and any theme that sets font / headFont)
const notoSans = loadNotoSans("normal", { weights: ["500", "600", "700"], subsets: ["greek", "latin"] });
const notoSerif = loadNotoSerif("normal", { weights: ["600", "700", "800"], subsets: ["greek", "latin"] });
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
  /** body font (default Inter) and heading font (default: the body font) */
  font?: string;
  headFont?: string;
  /** colour of the highlight ring on screenshots (default: the accent) */
  ring?: string;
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
  // the shop's own look: deep burgundy like the site header, antique gold like the logo, a serif for headings
  tsavalos: {
    bg: "#35171A",
    bg2: "#5A2524",
    panel: "#4A2124",
    ink: "#FBF1DA",
    soft: "#EAD9B5",
    muted: "#C9B38A",
    hair: "#7A4A3A",
    accent: "#D9AE4B",
    accent2: "#B5483A",
    onAccent: "#2E1114",
    shadow: "rgba(0,0,0,0.45)",
    font: notoSans.fontFamily,
    headFont: notoSerif.fontFamily,
    ring: "#F2B63A",
  },
};
