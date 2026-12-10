// INTERNAL MIGRATION ADAPTER (not a public API). Our existing scene code in video-projects/remotion-studio/src/studio
// and the study fixtures in research/remotion/fixtures import names from the old library. At bundle time the engine
// points that import at this file (engine/node/bundle.mjs), so the same scene code runs on the engine unchanged
// while the scenes are migrated. Every name maps onto an engine API; behaviour comes from our own specs
// (research/remotion/specs), never from the old library's code. New code uses engine/core directly.
import React, { useContext } from "react";
import {
  abort,
  Chain,
  Ease,
  Fill,
  Footage,
  Hold,
  mixColors,
  Picture,
  Repeat,
  registerVideos,
  resume,
  seeded,
  Segment,
  springLength,
  springValue,
  tween,
  useFrame,
  useRepeat,
  useVideo,
  wait,
  asset,
} from "../../core/index";

// ------------------------------------------------------------------------------------------------ time and layout
export const AbsoluteFill = Fill;
export const useCurrentFrame = useFrame;
export const useVideoConfig = useVideo;

type SeqProps = {
  from?: number;
  durationInFrames?: number;
  trimBefore?: number;
  playbackRate?: number;
  freeze?: number;
  width?: number;
  height?: number;
  layout?: "absolute-fill" | "none";
  premountFor?: number;
  postmountFor?: number;
  style?: React.CSSProperties;
  className?: string;
  name?: string;
  children?: React.ReactNode;
};
export const Sequence: React.FC<SeqProps> = ({ trimBefore, playbackRate, freeze, layout, premountFor: _p, postmountFor: _q, ...rest }) => (
  <Segment {...rest} skip={trimBefore} rate={playbackRate} freezeAt={freeze} layout={layout === "none" ? "none" : "fill"} />
);

export const Freeze: React.FC<{ frame: number; active?: boolean; children?: React.ReactNode }> = (p) => <Hold {...p} />;

export const Loop: React.FC<{ durationInFrames: number; times?: number; layout?: "absolute-fill" | "none"; style?: React.CSSProperties; name?: string; children?: React.ReactNode }> &
  { useLoop: () => { iteration: number; durationInFrames: number } | null } = Object.assign(
  ({ layout, ...p }: any) => <Repeat {...p} layout={layout === "none" ? "none" : "fill"} />,
  { useLoop: useRepeat },
);

const SeriesSequence: React.FC<any> = () => null;
export const Series: React.FC<{ children?: React.ReactNode }> & { Sequence: React.FC<any> } = Object.assign(
  ({ children }: { children?: React.ReactNode }) => (
    <Chain>
      {React.Children.map(children, (c) => {
        if (!React.isValidElement(c)) return c;
        const { layout, ...p } = c.props as any;
        return <Chain.Item key={c.key} {...p} layout={layout === "none" ? "none" : "fill"} />;
      })}
    </Chain>
  ),
  { Sequence: SeriesSequence },
);

// ------------------------------------------------------------------------------------------------ media
export const staticFile = asset;
export const Img = Picture;

type VideoProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  trimBefore?: number;
  startFrom?: number;
  trimAfter?: number;
  endAt?: number;
  playbackRate?: number;
  muted?: boolean;
  volume?: number | ((f: number) => number);
  transparent?: boolean;
  toneMapped?: boolean;
};
export const OffthreadVideo: React.FC<VideoProps> = ({ trimBefore, startFrom, trimAfter: _a, endAt: _b, playbackRate, toneMapped: _t, ...rest }) => (
  <Footage {...rest} skip={trimBefore ?? startFrom ?? 0} rate={playbackRate ?? 1} />
);
// Browser-decoded video is never trusted for renders (specs/media.md): the engine shows decoded frames instead.
export const Html5Video = OffthreadVideo;
export const Video = OffthreadVideo;
// Audio in compositions is not rendered by the engine yet (P1, MEDIA-04): the studio mixes sound with FFmpeg.
export const Audio: React.FC<any> = () => null;
export const Html5Audio = Audio;

// ------------------------------------------------------------------------------------------------ maths
export const interpolate = tween;
export const interpolateColors = mixColors;
export const Easing = Ease;
export const spring = springValue;
export const measureSpring = springLength;
export const random = seeded;

// ------------------------------------------------------------------------------------------------ render barrier
export const delayRender = (label?: string, opts?: { timeoutInMilliseconds?: number; retries?: number }) => wait(label ?? "delayRender", { timeoutMs: opts?.timeoutInMilliseconds });
export const continueRender = (handle: number) => resume(handle);
export const cancelRender = (err: unknown) => abort(err);

// ------------------------------------------------------------------------------------------------ registration
type CompProps = {
  id: string;
  component?: React.ComponentType<any>;
  lazyComponent?: () => Promise<{ default: React.ComponentType<any> }>;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  defaultProps?: Record<string, unknown>;
  calculateMetadata?: (a: { props: any; defaultProps: any }) => any;
};
const Collect = React.createContext<((p: CompProps) => void) | null>(null);

/** Registers a video while the root is collected; renders nothing. */
export const Composition: React.FC<CompProps> = (p) => {
  const add = useContext(Collect);
  add?.(p);
  return null;
};
export const Still: React.FC<CompProps> = (p) => <Composition {...p} durationInFrames={1} fps={p.fps ?? 30} />;
export const Folder: React.FC<{ name?: string; children?: React.ReactNode }> = ({ children }) => <>{children}</>;

/** Collects every <Composition> under `Root` (rendered once, off screen) and registers them with the engine. */
export function registerRoot(Root: React.ComponentType) {
  const found: CompProps[] = [];
  // a tiny synchronous walk: render the root's element tree without a DOM
  const walk = (node: React.ReactNode): void => {
    if (node == null || typeof node === "boolean") return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (!React.isValidElement(node)) return;
    const el = node as React.ReactElement<any>;
    if (el.type === Composition) return void found.push(el.props);
    if (el.type === Still) return void found.push({ ...el.props, durationInFrames: 1, fps: el.props.fps ?? 30 });
    if (el.type === React.Fragment || el.type === Folder) return walk(el.props.children);
    if (typeof el.type === "function") return walk((el.type as any)(el.props));
    walk(el.props?.children);
  };
  walk(<Root />);
  registerVideos(
    found.map((c) => ({
      id: c.id,
      component: c.component!,
      width: c.width,
      height: c.height,
      fps: c.fps,
      durationInFrames: c.durationInFrames,
      defaultProps: c.defaultProps,
      metadata: c.calculateMetadata ? (a: any) => c.calculateMetadata!(a) : undefined,
    })),
  );
}

export const getInputProps = () => (window as any).__engineInputProps ?? {};
