import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { TRANSITION_FRAMES } from "./theme";
import { Scene1Annoyance, SCENE1_FRAMES } from "./scenes/Scene1Annoyance";
import { Scene2WhyItMatters, SCENE2_FRAMES } from "./scenes/Scene2WhyItMatters";
import { Scene3Idea, SCENE3_FRAMES } from "./scenes/Scene3Idea";
import { Scene4WhosWho, SCENE4_FRAMES } from "./scenes/Scene4WhosWho";
import { Scene5Demo, SCENE5_FRAMES } from "./scenes/Scene5Demo";
import { Scene6HowItWorks, SCENE6_FRAMES } from "./scenes/Scene6HowItWorks";
import { Scene7HowYouStart, SCENE7_FRAMES } from "./scenes/Scene7HowYouStart";
import { Scene8WhatYouGain, SCENE8_FRAMES } from "./scenes/Scene8WhatYouGain";
import { Scene9Close, SCENE9_FRAMES } from "./scenes/Scene9Close";

const SCENES = [
  { name: "1 The annoyance", frames: SCENE1_FRAMES, C: Scene1Annoyance },
  { name: "2 Why it matters", frames: SCENE2_FRAMES, C: Scene2WhyItMatters },
  { name: "3 The idea", frames: SCENE3_FRAMES, C: Scene3Idea },
  { name: "4 Who's who", frames: SCENE4_FRAMES, C: Scene4WhosWho },
  { name: "5 The demo", frames: SCENE5_FRAMES, C: Scene5Demo },
  { name: "6 How it works", frames: SCENE6_FRAMES, C: Scene6HowItWorks },
  { name: "7 How you start", frames: SCENE7_FRAMES, C: Scene7HowYouStart },
  { name: "8 What you gain", frames: SCENE8_FRAMES, C: Scene8WhatYouGain },
  { name: "9 Close", frames: SCENE9_FRAMES, C: Scene9Close },
];

export const EXPLAINER_DURATION =
  SCENES.reduce((sum, s) => sum + s.frames, 0) -
  (SCENES.length - 1) * TRANSITION_FRAMES;

export const Explainer: React.FC = () => (
  <TransitionSeries>
    {SCENES.flatMap((s, i) => [
      ...(i > 0
        ? [
            <TransitionSeries.Transition
              key={`t${i}`}
              presentation={fade()}
              timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })}
            />,
          ]
        : []),
      <TransitionSeries.Sequence
        key={s.name}
        name={s.name}
        durationInFrames={s.frames}
      >
        <s.C />
      </TransitionSeries.Sequence>,
    ])}
  </TransitionSeries>
);
