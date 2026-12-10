// The frame clock: which frame every part of a video sees, and which parts are mounted at all.
// Behaviour follows research/remotion/specs/timing.md (rules 1-8), written from black-box measurements.
import React, { createContext, useContext } from "react";

export type VideoInfo = {
  id: string;
  width: number;
  height: number;
  fps: number;
  /** length of the innermost time window (the whole video at the top level) */
  durationInFrames: number;
  defaultProps: Record<string, unknown>;
  props: Record<string, unknown>;
};

type Clock = { frame: number; window: number };
const ClockCtx = createContext<Clock>({ frame: 0, window: 1 });
export const VideoCtx = createContext<VideoInfo | null>(null);

/** The frame this part of the video is at (local to the nearest Segment, Hold or Repeat). */
export const useFrame = (): number => useContext(ClockCtx).frame;

/** Size, fps and length as seen from here: Segments may narrow the length and override the size. */
export function useVideo(): VideoInfo {
  const v = useContext(VideoCtx);
  if (!v) throw new Error("useVideo() was called outside a video");
  return { ...v, durationInFrames: useContext(ClockCtx).window };
}

/** Top of the tree: the absolute frame of the video. */
export const ClockRoot: React.FC<{ frame: number; video: VideoInfo; children: React.ReactNode }> = ({ frame, video, children }) => (
  <VideoCtx.Provider value={video}>
    <ClockCtx.Provider value={{ frame, window: video.durationInFrames }}>{children}</ClockCtx.Provider>
  </VideoCtx.Provider>
);

/** A layer that covers the whole frame: absolute, inset 0, flex column. */
export const Fill = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ style, ...rest }, ref) => (
  <div
    ref={ref}
    {...rest}
    style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%", display: "flex", flexDirection: "column", ...style }}
  />
));
Fill.displayName = "Fill";

export type SegmentProps = {
  /** first frame (in the parent's frames); may be negative or fractional */
  from?: number;
  /** how many of its own frames it lasts; default: until the parent ends */
  durationInFrames?: number;
  /** frames skipped at the start of the children's time */
  skip?: number;
  /** speed of the children's time (2 = twice as fast, occupies half as many frames) */
  rate?: number;
  /** children see this frame for as long as the segment is mounted */
  freezeAt?: number;
  /** override the size children see through useVideo() */
  width?: number;
  height?: number;
  /** "fill": wrap children in a full-frame layer (default); "none": no wrapper element */
  layout?: "fill" | "none";
  style?: React.CSSProperties;
  className?: string;
  name?: string;
  children?: React.ReactNode;
};

/** A stretch of time: mounted only inside its window, children count frames from its start. */
export const Segment: React.FC<SegmentProps> = ({ from = 0, durationInFrames = Infinity, skip = 0, rate = 1, freezeAt, width, height, layout = "fill", style, className, name, children }) => {
  const parent = useContext(ClockCtx);
  const video = useContext(VideoCtx);
  if (!(durationInFrames > 0) && durationInFrames !== Infinity) throw new Error(`Segment${name ? ` "${name}"` : ""}: durationInFrames must be above 0 (got ${durationInFrames})`);
  const rel = parent.frame - from;
  const occupied = durationInFrames / rate;
  if (rel < 0 || rel >= occupied) return null;
  const frame = freezeAt ?? rel * rate + skip;
  // measured (EXP-TIME-02 seqTrim): the length seen inside includes the skipped frames (dur 10 + skip 5 -> 15)
  const window = Math.min(durationInFrames, parent.window - from) + skip;
  let content = <ClockCtx.Provider value={{ frame, window }}>{children}</ClockCtx.Provider>;
  if (video && (width !== undefined || height !== undefined)) content = <VideoCtx.Provider value={{ ...video, width: width ?? video.width, height: height ?? video.height }}>{content}</VideoCtx.Provider>;
  if (layout === "none") return content;
  return (
    <Fill style={style} className={className} data-segment={name}>
      {content}
    </Fill>
  );
};

/** Children see a fixed frame while active (they stay mounted only where the parent is). */
export const Hold: React.FC<{ frame: number; active?: boolean; children?: React.ReactNode }> = ({ frame, active = true, children }) => {
  const parent = useContext(ClockCtx);
  if (!active) return <>{children}</>;
  return <ClockCtx.Provider value={{ frame, window: parent.window }}>{children}</ClockCtx.Provider>;
};

const RepeatCtx = createContext<{ iteration: number; durationInFrames: number } | null>(null);
/** Inside a Repeat: which pass is playing and how long one pass is. */
export const useRepeat = () => useContext(RepeatCtx);

/** Plays its children again and again, each pass `durationInFrames` long, `times` passes (default: forever). */
export const Repeat: React.FC<{ durationInFrames: number; times?: number; layout?: "fill" | "none"; style?: React.CSSProperties; name?: string; children?: React.ReactNode }> = ({
  durationInFrames,
  times = Infinity,
  layout = "fill",
  style,
  name,
  children,
}) => {
  const parent = useContext(ClockCtx);
  if (!(durationInFrames > 0)) throw new Error(`Repeat${name ? ` "${name}"` : ""}: durationInFrames must be above 0`);
  if (parent.frame < 0 || parent.frame >= durationInFrames * times) return null;
  const iteration = Math.floor(parent.frame / durationInFrames);
  const frame = parent.frame - iteration * durationInFrames;
  const content = (
    <RepeatCtx.Provider value={{ iteration, durationInFrames }}>
      {/* measured (EXP-TIME-02 loopIter): the last pass is cut short by the end of the parent (45 - 42 -> 3) */}
      <ClockCtx.Provider value={{ frame, window: Math.min(durationInFrames, parent.window - iteration * durationInFrames) }}>{children}</ClockCtx.Provider>
    </RepeatCtx.Provider>
  );
  return layout === "none" ? content : <Fill style={style}>{content}</Fill>;
};

export type ChainItemProps = Omit<SegmentProps, "from"> & { durationInFrames: number; offset?: number };
/** One item of a Chain. Only valid as a direct child of Chain. */
export const ChainItem: React.FC<ChainItemProps> = () => null;

/** Children (ChainItem) play one after another; `offset` moves an item and everything after it. */
export const Chain: React.FC<{ children?: React.ReactNode }> & { Item: typeof ChainItem } = Object.assign(
  ({ children }: { children?: React.ReactNode }) => {
    let at = 0;
    const out: React.ReactNode[] = [];
    React.Children.forEach(children, (child, i) => {
      if (!React.isValidElement(child)) return;
      if (child.type !== ChainItem) throw new Error("Chain only accepts Chain.Item children");
      const { durationInFrames, offset = 0, children: kids, ...rest } = child.props as ChainItemProps;
      at += offset;
      out.push(
        <Segment key={child.key ?? i} from={at} durationInFrames={durationInFrames} {...rest}>
          {kids}
        </Segment>,
      );
      at += durationInFrames;
    });
    return <>{out}</>;
  },
  { Item: ChainItem },
);
