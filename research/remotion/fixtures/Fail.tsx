import React, { useState } from "react";
import { AbsoluteFill, delayRender, Img, staticFile, useCurrentFrame } from "remotion";

// EXP-CORE-02: failure modes. Each composition is expected to make the render fail; the harness records the
// error class, how long it took to fail, and what the error says about the cause.

/** delayRender that is never continued, with a 3 s timeout. */
export const FailDelay: React.FC = () => {
  useState(() => delayRender("never-continued", { timeoutInMilliseconds: 3000 }));
  return <AbsoluteFill style={{ background: "#400" }} />;
};

/** Component that throws at frame 5. */
export const FailThrow: React.FC = () => {
  const f = useCurrentFrame();
  if (f === 5) throw new Error("fixture-error-at-frame-5");
  return <AbsoluteFill style={{ background: "#040" }} />;
};

/** Img pointing at a file that does not exist (default retries). */
export const FailImg: React.FC = () => (
  <AbsoluteFill>
    <Img src={staticFile("does-not-exist.png")} />
  </AbsoluteFill>
);

/** M4 re-test of the FailDelay anomaly: where the handle is opened and its timeout come from input props. */
export const DelayTimeout: React.FC<{ where: "state" | "effect"; timeout: number }> = ({ where, timeout }) => {
  useState(() => (where === "state" ? delayRender("probe-state", { timeoutInMilliseconds: timeout }) : null));
  React.useEffect(() => {
    if (where === "effect") delayRender("probe-effect", { timeoutInMilliseconds: timeout });
  }, [where, timeout]);
  return <AbsoluteFill style={{ background: "#004" }} />;
};
