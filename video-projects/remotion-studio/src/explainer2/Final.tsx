import { AbsoluteFill } from "remotion";
import { Shell } from "./kit";
import type { Kind } from "./kit";
import { SC, TL } from "./tl";
import { Problem } from "./scenes/Problem";
import { Why } from "./scenes/Why";
import { Idea } from "./scenes/Idea";
import { Reveal } from "./scenes/Reveal";
import { Who } from "./scenes/Who";
import { Demo } from "./scenes/Demo";
import { How } from "./scenes/How";
import { Start } from "./scenes/Start";
import { Gain } from "./scenes/Gain";
import { Close } from "./scenes/Close";

export const FINAL_FRAMES = TL.frames;

// scene, range, kind of transition INTO the scene
const SCENES: { id: string; start: number; end: number; kind: Kind; C: React.FC }[] = [
  { id: "problem", start: 0, end: SC.why.start, kind: "none", C: Problem },
  { id: "why", start: SC.why.start, end: SC.idea.start, kind: "whip", C: Why },
  { id: "idea", start: SC.idea.start, end: SC.reveal.start, kind: "dark", C: Idea },
  { id: "reveal", start: SC.reveal.start, end: SC.who.start, kind: "flash", C: Reveal },
  { id: "who", start: SC.who.start, end: SC.demo.start, kind: "zoom", C: Who },
  { id: "demo", start: SC.demo.start, end: SC.how.start, kind: "up", C: Demo },
  { id: "how", start: SC.how.start, end: SC.start.start, kind: "whip", C: How },
  { id: "start", start: SC.start.start, end: SC.gain.start, kind: "zoom", C: Start },
  { id: "gain", start: SC.gain.start, end: SC.close.start, kind: "up", C: Gain },
  { id: "close", start: SC.close.start, end: TL.total, kind: "dark", C: Close },
];

export const Final: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "#FFF8F1",
      // sub-pixel text positioning: moving text glides instead of snapping to whole pixels
      textRendering: "geometricPrecision",
      WebkitFontSmoothing: "antialiased",
      fontKerning: "normal",
    }}
  >
    {SCENES.map((s, i) => (
      <Shell
        key={s.id}
        start={s.start}
        end={s.end}
        inKind={s.kind}
        outKind={SCENES[i + 1] ? SCENES[i + 1].kind : "none"}
      >
        <s.C />
      </Shell>
    ))}
  </AbsoluteFill>
);
