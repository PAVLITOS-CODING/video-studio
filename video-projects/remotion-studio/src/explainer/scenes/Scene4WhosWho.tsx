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

export const SCENE4_FRAMES = 300;

const lines: CaptionLine[] = [
  { text: "Three people are involved.", from: 10, to: 120 },
  { text: "A reader. A website owner. And a business.", from: 130, to: 290 },
];

export const Scene4WhosWho: React.FC = () => {
  const frame = useCurrentFrame();
  const f0 = between(frame, 140, 195);
  const f1 = between(frame, 195, 245);
  const f2 = between(frame, 245, 400);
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
        <Rise start={20}>
          <RoleCard
            icon={<PersonIcon size={78} />}
            title="Reader"
            sub="Reads the article"
            focus={f0}
          />
        </Rise>
        <Rise start={38}>
          <RoleCard
            icon={<SiteIcon size={78} />}
            title="Website owner"
            sub="Publishes the article"
            tag="ALSO CALLED THE PUBLISHER"
            focus={f1}
          />
        </Rise>
        <Rise start={56}>
          <RoleCard
            icon={<ShopIcon size={78} />}
            title="Business"
            sub="The business being promoted"
            tag="ALSO CALLED THE ADVERTISER"
            focus={f2}
          />
        </Rise>
      </AbsoluteFill>
      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
