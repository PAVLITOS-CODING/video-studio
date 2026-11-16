import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ease } from "../anim";
import {
  AdPopup,
  Article,
  Backdrop,
  BrowserWindow,
  CaptionLine,
  Captions,
  Cursor,
  Rise,
} from "../ui";

export const SCENE5_FRAMES = 420;

const lines: CaptionLine[] = [
  { text: "Some words in the article glow.", from: 15, to: 130 },
  { text: "Tap one, and a small card opens right there.", from: 140, to: 270 },
  {
    text: "Nothing is covered. The reader stays in the story.",
    from: 280,
    to: 410,
  },
];

// Overlay rendered inside the "hotel" keyword: cursor + pop-up share its coordinates.
const HotelOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const move = ease(frame, 95, 160);
  const x = 62 + (1 - move) * 520;
  const y = 44 + (1 - move) * 230;
  const tapP = (frame - 165) / 30;
  const pop = ease(frame, 178, 208);
  return (
    <>
      <Cursor
        x={x}
        y={y}
        ripple={tapP}
        opacity={ease(frame, 90, 105)}
      />
      <AdPopup p={pop} />
    </>
  );
};

export const Scene5Demo: React.FC = () => {
  const frame = useCurrentFrame();
  const hotel = ease(frame, 45, 75);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Rise
        start={0}
        dur={30}
        style={{ position: "absolute", left: 280, top: 150 }}
      >
        <BrowserWindow width={1360} height={620}>
          <Article
            fontSize={40}
            hotel={hotel}
            hotelGlow={frame < 175}
            hotelOverlay={<HotelOverlay />}
          />
        </BrowserWindow>
      </Rise>
      <Captions lines={lines} />
    </AbsoluteFill>
  );
};
