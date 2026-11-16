import { AbsoluteFill } from "remotion";
import { CAPTION_HIDE, Captions, Flash, PanelWipe, Scene } from "./kit";
import type { TKind } from "./kit";
import { SC, TL } from "./tl";
import { Hook } from "./scenes/Hook";
import { Reveal } from "./scenes/Reveal";
import { Demo } from "./scenes/Demo";
import { How } from "./scenes/How";
import { Setup } from "./scenes/Setup";
import { Gain } from "./scenes/Gain";
import { Close } from "./scenes/Close";

export const SOCIAL_FRAMES = TL.frames;

// scene, range, transition INTO the scene
const SCENES: { id: string; kind: TKind; C: React.FC }[] = [
  { id: "hook", kind: "cut", C: Hook },
  { id: "reveal", kind: "circle", C: Reveal },
  { id: "demo", kind: "push", C: Demo },
  { id: "how", kind: "panel", C: How },
  { id: "setup", kind: "zoom", C: Setup },
  { id: "gain", kind: "push", C: Gain },
  { id: "close", kind: "panel", C: Close },
];

export const Social: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "#FFF8F1",
      textRendering: "geometricPrecision",
      WebkitFontSmoothing: "antialiased",
      fontKerning: "normal",
      overflow: "hidden",
    }}
  >
    {SCENES.map((s, i) => (
      <Scene
        key={s.id}
        start={SC[s.id].start}
        end={SC[s.id].end}
        inKind={s.kind}
        outKind={SCENES[i + 1] ? SCENES[i + 1].kind : "cut"}
      >
        <s.C />
      </Scene>
    ))}
    {SCENES.filter((s) => s.kind === "panel").map((s) => (
      <PanelWipe key={s.id} at={SC[s.id].start} />
    ))}
    <Flash at={SC.reveal.start} />
    <Captions hideFrom={CAPTION_HIDE} />
  </AbsoluteFill>
);
