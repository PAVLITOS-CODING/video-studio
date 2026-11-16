import { AbsoluteFill, useCurrentFrame } from "remotion";
import { between } from "../anim";
import {
  Backdrop,
  CaptionLine,
  Captions,
  PersonIcon,
  RoleCard,
  Rise,
  ShopIcon,
  SiteIcon,
} from "../ui";

export const SCENE8_FRAMES = 420;

const lines: CaptionLine[] = [
  { text: "Readers aren't interrupted.", from: 10, to: 135 },
  {
    text: "Website owners get more value from articles they already have — even older ones.",
    from: 145,
    to: 275,
  },
  {
    text: "Businesses are shown where interest already exists.",
    from: 285,
    to: 410,
  },
];

export const Scene8WhatYouGain: React.FC = () => {
  const frame = useCurrentFrame();
  const f0 = between(frame, 15, 150);
  const f1 = between(frame, 150, 290);
  const f2 = between(frame, 290, 9999);
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 60,
          paddingBottom: 150,
        }}
      >
        <Rise start={5}>
          <RoleCard
            icon={<PersonIcon size={78} />}
            title="Reader"
            sub="Reading isn't interrupted"
            focus={f0}
          />
        </Rise>
        <Rise start={17}>
          <RoleCard
            icon={<SiteIcon size={78} />}
            title="Website owner"
            sub="More value from existing articles"
            focus={f1}
          />
        </Rise>
        <Rise start={29}>
          <RoleCard
            icon={<ShopIcon size={78} />}
            title="Business"
            sub="Shown where interest already exists"
            focus={f2}
          />
        </Rise>
      </AbsoluteFill>
      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
