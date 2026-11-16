import { Composition } from "remotion";
import { MyComposition } from "./Composition";
import { SmokeTest } from "./SmokeTest";
import { Explainer, EXPLAINER_DURATION } from "./explainer/Explainer";
import { Final, FINAL_FRAMES } from "./explainer2/Final";
import { Final as FinalV3, V3_FRAMES } from "./explainer3/Final";
import { Social, SOCIAL_FRAMES } from "./social/Social";
import { Onboarding, ONBOARDING_FRAMES } from "./plantaki/Onboarding";
import { StudioVideo } from "./studio/StudioVideo";
import { DEFAULT_PROPS } from "./studio/types";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition
        id="Explainer"
        component={Explainer}
        durationInFrames={EXPLAINER_DURATION}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="AdsInTxtFinal"
        component={Final}
        durationInFrames={FINAL_FRAMES}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="AdsInTxtV3"
        component={FinalV3}
        durationInFrames={V3_FRAMES}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="AdsInTxtSocial"
        component={Social}
        durationInFrames={SOCIAL_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="PlantakiOnboarding"
        component={Onboarding}
        durationInFrames={ONBOARDING_FRAMES}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="StudioVideo"
        component={StudioVideo}
        durationInFrames={DEFAULT_PROPS.durationInFrames}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={DEFAULT_PROPS}
        calculateMetadata={({ props }) => ({
          durationInFrames: props.durationInFrames,
          width: props.width,
          height: props.height,
          fps: props.fps,
        })}
      />
      <Composition
        id="SmokeTest"
        component={SmokeTest}
        durationInFrames={90}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
