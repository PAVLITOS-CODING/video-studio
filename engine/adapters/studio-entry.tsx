// Registers the studio's story video (StudioVideo, our own scene code) with the engine. The scene code still uses
// the old import names; engine/node/bundle.mjs points them at the internal migration adapter.
import { registerVideos } from "../core/index";
import { StudioVideo } from "../../video-projects/remotion-studio/src/studio/StudioVideo";
import { DEFAULT_PROPS } from "../../video-projects/remotion-studio/src/studio/types";

registerVideos([
  {
    id: "StudioVideo",
    component: StudioVideo as any,
    width: 1920,
    height: 1080,
    fps: 30,
    durationInFrames: DEFAULT_PROPS.durationInFrames,
    defaultProps: DEFAULT_PROPS as any,
    // size, fps and length come from the props (the timeline computes them)
    metadata: ({ props }: { props: any }) => ({ durationInFrames: props.durationInFrames, width: props.width, height: props.height, fps: props.fps }),
  },
]);
