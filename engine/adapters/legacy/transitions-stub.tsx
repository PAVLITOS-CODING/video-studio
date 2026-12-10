// INTERNAL MIGRATION ADAPTER: scene transitions are a P1 feature (TRAN-01/02) not built yet. Only the study
// fixtures import them; rendering one fails with a clear message instead of silently looking different.
import React from "react";
import { springLength } from "../../core/math";

const notYet = (what: string): never => {
  throw new Error(`${what} is not supported by the render engine yet (planned for M7, TRAN-01/02)`);
};
export const TransitionSeries: React.FC<any> & { Sequence: React.FC<any>; Transition: React.FC<any>; Overlay: React.FC<any> } = Object.assign(() => notYet("TransitionSeries"), {
  Sequence: () => null,
  Transition: () => null,
  Overlay: () => null,
});
// Timings already answer their length (the fixtures compute totals at load time); the progress curve comes with M7.
export const linearTiming = (o: { durationInFrames: number }) => ({ kind: "linear", o, getDurationInFrames: () => o.durationInFrames });
export const springTiming = (o: { config?: Record<string, number>; durationInFrames?: number; durationRestThreshold?: number } = {}) => ({
  kind: "spring",
  o,
  getDurationInFrames: ({ fps }: { fps: number }) => o.durationInFrames ?? springLength({ fps, config: o.config, threshold: o.durationRestThreshold }),
});
export const useTransitionProgress = () => notYet("useTransitionProgress");
const presentation = (name: string) => (o?: unknown) => ({ name, o });
export const fade = presentation("fade");
export const slide = presentation("slide");
export const wipe = presentation("wipe");
export const flip = presentation("flip");
export const clockWipe = presentation("clockWipe");
export const iris = presentation("iris");
export const none = presentation("none");
