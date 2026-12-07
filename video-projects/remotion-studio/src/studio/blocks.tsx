import React from "react";
import { AbsoluteFill, Easing, Freeze, Img, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneProps, StudioProps } from "./types";
import type { Theme } from "./theme";
import { pad, revealAt, Rise, useLayout, useSpring } from "./ui";
import { Logos3DBlock } from "./Logos3D";
import { ProductBlock } from "./Product3D";
import { ChecklistBlock, CountdownBlock, GraphBlock, NotificationsBlock, TogglesBlock, WordBlock } from "./effects";

export type BlockProps = { s: SceneProps; t: Theme; accent: string; brand: StudioProps["brand"] };

const Word: React.FC<{ delay: number; children: React.ReactNode }> = ({ delay, children }) => {
  const p = useSpring(delay, 30);
  return (
    <span style={{ display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 40}px)`, filter: p < 0.999 ? `blur(${(1 - p) * 10}px)` : undefined, marginRight: "0.28em" }}>
      {children}
    </span>
  );
};

const Eyebrow: React.FC<{ text?: string; accent: string; delay?: number }> = ({ text, accent, delay = 0 }) => {
  const { u } = useLayout();
  if (!text) return null;
  return (
    <Rise delay={delay}>
      <div style={{ fontSize: 30 * u, letterSpacing: 5 * u, textTransform: "uppercase", color: accent, fontWeight: 700 }}>
        {text}
      </div>
    </Rise>
  );
};

export const Heading: React.FC<{ s: SceneProps; t: Theme; accent: string; size?: number; delay?: number }> = ({
  s,
  t,
  accent,
  size,
  delay = 0,
}) => {
  const { u, portrait } = useLayout();
  if (!s.title) return null;
  const fs = (size ?? (portrait ? 76 : 76)) * u;
  return (
    <div>
      <Eyebrow text={s.eyebrow} accent={accent} delay={delay} />
      <div style={{ fontFamily: t.headFont, fontSize: fs, fontWeight: 800, lineHeight: 1.1, color: t.ink, letterSpacing: -1.5 * u, marginTop: s.eyebrow ? 14 * u : 0 }}>
        {s.title.split(" ").map((w, i) => (
          <Word key={i} delay={delay + 4 + i * 3}>
            {w}
          </Word>
        ))}
      </div>
      {s.subtitle ? (
        <Rise delay={delay + 10}>
          <div style={{ fontSize: 42 * u, color: t.soft, marginTop: 18 * u, lineHeight: 1.35, fontWeight: 500 }}>{s.subtitle}</div>
        </Rise>
      ) : null}
    </div>
  );
};

export const Frame: React.FC<{ children: React.ReactNode; justify?: "center" | "flex-start"; gap?: number }> = ({
  children,
  justify = "center",
  gap = 48,
}) => {
  const { u, portrait } = useLayout();
  return (
    <AbsoluteFill
      style={{
        justifyContent: justify,
        padding: `${(portrait ? 190 : 140) * u}px ${pad(u, portrait)}px ${(portrait ? 300 : 190) * u}px`,
        gap: gap * u,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- title
export const TitleBlock: React.FC<BlockProps> = ({ s, t, accent, brand }) => {
  const { u, portrait } = useLayout();
  const bar = useSpring(14, 30);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <Rise delay={0} style={{ position: "absolute", top: (portrait ? 110 : 90) * u, left: pad(u, portrait) }}>
        <BrandMark brand={brand} t={t} big />
      </Rise>
      <Eyebrow text={s.eyebrow} accent={accent} delay={4} />
      <div
        style={{
          fontFamily: t.headFont,
          fontSize: (portrait ? 108 : 124) * u,
          fontWeight: 800,
          lineHeight: 1.03,
          color: t.ink,
          letterSpacing: -3 * u,
          marginTop: 22 * u,
        }}
      >
        {(s.title ?? "").split(" ").map((w, i) => (
          <Word key={i} delay={8 + i * 4}>
            {w}
          </Word>
        ))}
      </div>
      <div style={{ height: 10 * u, width: 220 * u * bar, background: accent, borderRadius: 6 * u, marginTop: 36 * u }} />
      {s.subtitle ? (
        <Rise delay={22}>
          <div style={{ fontSize: 48 * u, color: t.soft, marginTop: 34 * u, lineHeight: 1.35, fontWeight: 500, maxWidth: portrait ? "100%" : "70%" }}>
            {s.subtitle}
          </div>
        </Rise>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- section
export const SectionBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  const p = useSpring(0, 30);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <div style={{ position: "absolute", right: pad(u, portrait) * 0.7, top: "50%", transform: `translateY(-50%) scale(${0.9 + 0.1 * p})`, fontSize: 520 * u, fontWeight: 800, color: accent, opacity: 0.1 * p, letterSpacing: -20 * u }}>
        {s.value ?? ""}
      </div>
      <Heading s={s} t={t} accent={accent} size={portrait ? 92 : 104} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- bullets
export const BulletsBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  const items = s.items ?? [];
  const fs = (items.length > 4 ? 42 : 48) * u;
  return (
    <Frame>
      <Heading s={s} t={t} accent={accent} size={portrait ? 70 : 72} />
      <div style={{ display: "flex", flexDirection: "column", gap: 22 * u }}>
        {items.map((it, i) => (
          <Rise key={i} delay={revealAt(s, i, items.length)} dy={28}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 26 * u,
                background: t.panel,
                border: `${2 * u}px solid ${t.hair}`,
                borderRadius: 24 * u,
                padding: `${24 * u}px ${34 * u}px`,
                boxShadow: `0 ${14 * u}px ${40 * u}px ${t.shadow}`,
              }}
            >
              <div style={{ width: 18 * u, height: 18 * u, borderRadius: "50%", background: accent, flexShrink: 0 }} />
              <div style={{ fontSize: fs, fontWeight: 600, color: t.ink, lineHeight: 1.25 }}>{it}</div>
            </div>
          </Rise>
        ))}
      </div>
    </Frame>
  );
};

// ---------------------------------------------------------------- image
export const ImageBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, width, height } = useLayout();
  const frame = useCurrentFrame();
  const hasTitle = Boolean(s.title);
  const maxW = portrait ? width - 120 * u : width - 280 * u;
  const maxH = portrait ? height * 0.44 : height * (hasTitle ? 0.46 : 0.64);
  const aspect = s.imageW && s.imageH ? s.imageW / s.imageH : 16 / 10;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  const zoom = interpolate(frame, [0, s.durationFrames], [1, 1.045], { easing: Easing.inOut(Easing.quad), extrapolateRight: "clamp" });
  const enter = useSpring(6, 30);
  const ringIn = useSpring(s.leadFrames + 24, 24);
  const ringPulse = 1 + 0.025 * Math.sin(frame / 7);
  return (
    <Frame gap={36}>
      {hasTitle ? <Heading s={s} t={t} accent={accent} size={portrait ? 64 : 60} /> : null}
      <div style={{ display: "flex", justifyContent: "center", flexDirection: "column", alignItems: "center", gap: 22 * u }}>
        <div
          style={{
            width: w,
            height: h,
            borderRadius: 22 * u,
            overflow: "hidden",
            position: "relative",
            background: t.panel,
            border: `${2 * u}px solid ${t.hair}`,
            boxShadow: `0 ${30 * u}px ${80 * u}px ${t.shadow}`,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 40 * u}px) scale(${zoom})`,
          }}
        >
          {s.image ? (
            <Img src={staticFile(s.image)} style={{ width: "100%", height: "100%", objectFit: "fill" }} />
          ) : (
            <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 36 * u, fontWeight: 600 }}>
              {s.label ?? "Screenshot goes here"}
            </AbsoluteFill>
          )}
          {s.ring ? (
            <div
              style={{
                position: "absolute",
                left: `${s.ring[0]}%`,
                top: `${s.ring[1]}%`,
                width: `${s.ring[2]}%`,
                height: `${s.ring[3]}%`,
                border: `${7 * u}px solid ${t.ring ?? accent}`,
                borderRadius: 16 * u,
                boxShadow: `0 0 0 ${8 * u}px ${(t.ring ?? accent)}44, 0 0 ${30 * u}px ${(t.ring ?? accent)}88`,
                opacity: ringIn,
                transform: `scale(${(0.9 + 0.1 * ringIn) * ringPulse})`,
              }}
            />
          ) : null}
        </div>
        {s.label && s.image ? (
          <Rise delay={s.leadFrames + 14}>
            <div style={{ fontSize: 46 * u, color: t.ink, fontWeight: 600, textAlign: "center", lineHeight: 1.25, maxWidth: width - 240 * u }}>{s.label}</div>
          </Rise>
        ) : null}
      </div>
    </Frame>
  );
};

// ---------------------------------------------------------------- animate (a photo whose lettering comes alive)
export const AnimateBlock: React.FC<BlockProps> = ({ s, t }) => {
  const { u } = useLayout();
  const frame = useCurrentFrame();
  // while the scene dissolves into the next one it lasts a little longer than the clip: hold the clip's last frame
  const clipFrame = Math.min(frame, Math.max(0, s.durationFrames - 2));
  const media = (style: React.CSSProperties) =>
    s.clip ? (
      <Freeze frame={clipFrame}>
        <OffthreadVideo src={staticFile(s.clip)} muted style={style} />
      </Freeze>
    ) : s.poster ? (
      <Img src={staticFile(s.poster)} style={style} />
    ) : null;
  if (!s.clip && !s.poster) {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 36 * u, fontWeight: 600 }}>
        Animation goes here
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* the clip, blurred and enlarged, fills the sides when its shape differs from the video's */}
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {media({ width: "100%", height: "100%", objectFit: "cover", filter: `blur(${40 * u}px) brightness(0.6)`, transform: "scale(1.15)" })}
      </AbsoluteFill>
      <AbsoluteFill>{media({ width: "100%", height: "100%", objectFit: "contain" })}</AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- clip (an uploaded video, shown whole on a blurred copy of itself)
export const ClipBlock: React.FC<BlockProps> = ({ s, t }) => {
  const { u } = useLayout();
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  if (!s.video) {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 36 * u, fontWeight: 600 }}>
        Video goes here
      </AbsoluteFill>
    );
  }
  // hold the last frame when the scene lasts longer than the video (narration, dissolve into the next scene)
  const held = Math.min(frame, Math.max(0, (s.videoFrames ?? s.durationFrames) - 2));
  const startFrom = Math.round((s.videoStart ?? 0) * fps);
  const media = (style: React.CSSProperties) => (
    <Freeze frame={held}>
      <OffthreadVideo src={staticFile(s.video!)} startFrom={startFrom} muted style={style} />
    </Freeze>
  );
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {media({ width: "100%", height: "100%", objectFit: "cover", filter: `blur(${40 * u}px) brightness(0.6)`, transform: "scale(1.15)" })}
      </AbsoluteFill>
      <AbsoluteFill>{media({ width: "100%", height: "100%", objectFit: "contain" })}</AbsoluteFill>
      {s.title ? (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "flex-start", padding: 64 * u }}>
          <div style={{ color: "#fff", fontSize: 44 * u, fontWeight: 800, textShadow: "0 2px 18px rgba(0,0,0,.7)" }}>{s.title}</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- stat
const parseStat = (v: string) => {
  const m = v.match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!m) return null;
  const num = parseFloat(m[2].replace(/,/g, ""));
  if (Number.isNaN(num)) return null;
  const dec = (m[2].split(".")[1] ?? "").length;
  return { pre: m[1], num, dec, suf: m[3], comma: m[2].includes(",") };
};

export const StatBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  const frame = useCurrentFrame();
  const parsed = parseStat(s.value ?? "");
  const p = interpolate(frame, [s.leadFrames, s.leadFrames + 45], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  let shown = s.value ?? "";
  if (parsed) {
    const n = parsed.num * p;
    let txt = n.toFixed(parsed.dec);
    if (parsed.comma) txt = Number(txt).toLocaleString("en-US", { minimumFractionDigits: parsed.dec, maximumFractionDigits: parsed.dec });
    shown = `${parsed.pre}${txt}${parsed.suf}`;
  }
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <Eyebrow text={s.eyebrow ?? s.title} accent={accent} />
      <div style={{ fontSize: (portrait ? 250 : 300) * u, fontWeight: 800, color: accent, lineHeight: 1, letterSpacing: -8 * u, marginTop: 10 * u }}>{shown}</div>
      <Rise delay={s.leadFrames + 18}>
        <div style={{ fontSize: 56 * u, fontWeight: 700, color: t.ink, marginTop: 14 * u, lineHeight: 1.15 }}>{s.label ?? s.subtitle}</div>
      </Rise>
      {s.note ? (
        <Rise delay={s.leadFrames + 30}>
          <div style={{ fontSize: 32 * u, color: t.soft, marginTop: 20 * u, maxWidth: portrait ? "100%" : "70%", lineHeight: 1.4 }}>{s.note}</div>
        </Rise>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- steps
export const StepsBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  const steps = s.steps ?? [];
  const row = !portrait && steps.length <= 4;
  return (
    <Frame>
      <Heading s={s} t={t} accent={accent} size={portrait ? 70 : 68} />
      <div style={{ display: "flex", flexDirection: row ? "row" : "column", gap: 26 * u }}>
        {steps.map((st, i) => (
          <Rise key={i} delay={revealAt(s, i, steps.length)} dy={30} style={{ flex: row ? 1 : undefined }}>
            <div
              style={{
                display: "flex",
                flexDirection: row ? "column" : "row",
                alignItems: row ? "flex-start" : "center",
                gap: 22 * u,
                background: t.panel,
                border: `${2 * u}px solid ${t.hair}`,
                borderRadius: 26 * u,
                padding: `${30 * u}px ${34 * u}px`,
                height: row ? "100%" : undefined,
                boxShadow: `0 ${14 * u}px ${40 * u}px ${t.shadow}`,
              }}
            >
              <div style={{ width: 80 * u, height: 80 * u, borderRadius: "50%", background: accent, color: t.onAccent, fontSize: 44 * u, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {i + 1}
              </div>
              <div>
                <div style={{ fontFamily: t.headFont, fontSize: 46 * u, fontWeight: 700, color: t.ink, lineHeight: 1.2 }}>{st.title}</div>
                {st.text ? <div style={{ fontSize: 36 * u, color: t.soft, marginTop: 10 * u, lineHeight: 1.35 }}>{st.text}</div> : null}
              </div>
            </div>
          </Rise>
        ))}
      </div>
    </Frame>
  );
};

// ---------------------------------------------------------------- compare
export const CompareBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  const side = (d: SceneProps["left"], hi: boolean, delay: number) => (
    <Rise delay={delay} dy={34} style={{ flex: 1 }}>
      <div
        style={{
          height: "100%",
          background: hi ? accent : t.panel,
          color: hi ? t.onAccent : t.ink,
          border: `${2 * u}px solid ${hi ? accent : t.hair}`,
          borderRadius: 30 * u,
          padding: `${38 * u}px ${42 * u}px`,
          boxShadow: `0 ${18 * u}px ${50 * u}px ${t.shadow}`,
        }}
      >
        <div style={{ fontSize: 44 * u, fontWeight: 800, marginBottom: 22 * u }}>{d?.title}</div>
        {(d?.items ?? []).map((it, i) => (
          <div key={i} style={{ fontSize: 32 * u, fontWeight: 500, lineHeight: 1.35, marginTop: 14 * u, display: "flex", gap: 16 * u, opacity: hi ? 1 : 0.9 }}>
            <span style={{ opacity: 0.7 }}>•</span>
            <span>{it}</span>
          </div>
        ))}
      </div>
    </Rise>
  );
  return (
    <Frame>
      <Heading s={s} t={t} accent={accent} size={portrait ? 66 : 64} />
      <div style={{ display: "flex", flexDirection: portrait ? "column" : "row", gap: 30 * u }}>
        {side(s.left, false, revealAt(s, 0, 2))}
        {side(s.right, true, revealAt(s, 1, 2))}
      </div>
    </Frame>
  );
};

// ---------------------------------------------------------------- quote
export const QuoteBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait } = useLayout();
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <Rise delay={0}>
        <div style={{ fontSize: 300 * u, lineHeight: 0.8, color: accent, fontWeight: 700, height: 170 * u, fontFamily: "Georgia, 'Times New Roman', serif" }}>“</div>
      </Rise>
      <Rise delay={8}>
        <div style={{ fontSize: (portrait ? 62 : 70) * u, fontWeight: 700, color: t.ink, lineHeight: 1.2, letterSpacing: -1 * u }}>{s.text}</div>
      </Rise>
      {s.author ? (
        <Rise delay={20}>
          <div style={{ fontSize: 34 * u, color: t.soft, marginTop: 36 * u, fontWeight: 600 }}>— {s.author}</div>
        </Rise>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- cta
export const CtaBlock: React.FC<BlockProps> = ({ s, t, accent, brand }) => {
  const { u, portrait } = useLayout();
  const pulse = 1 + 0.02 * Math.sin(useCurrentFrame() / 8);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <Rise delay={0} style={{ marginBottom: 40 * u }}>
        <BrandMark brand={brand} t={t} big />
      </Rise>
      <div style={{ fontFamily: t.headFont, fontSize: (portrait ? 96 : 104) * u, fontWeight: 800, color: t.ink, lineHeight: 1.1, letterSpacing: -3 * u }}>
        {(s.title ?? "").split(" ").map((w, i) => (
          <Word key={i} delay={6 + i * 3}>
            {w}
          </Word>
        ))}
      </div>
      {s.subtitle ? (
        <Rise delay={18}>
          <div style={{ fontSize: 46 * u, color: t.soft, marginTop: 26 * u, lineHeight: 1.35 }}>{s.subtitle}</div>
        </Rise>
      ) : null}
      {s.button ? (
        <Rise delay={s.leadFrames + 16}>
          <div
            style={{
              display: "inline-block",
              marginTop: 52 * u,
              background: accent,
              color: t.onAccent,
              fontSize: 54 * u,
              fontWeight: 700,
              padding: `${26 * u}px ${58 * u}px`,
              borderRadius: 999,
              transform: `scale(${pulse})`,
              boxShadow: `0 ${18 * u}px ${50 * u}px ${accent}55`,
            }}
          >
            {s.button}
          </div>
        </Rise>
      ) : null}
      {s.url ? (
        <Rise delay={s.leadFrames + 26}>
          <div style={{ fontSize: 42 * u, color: t.soft, marginTop: 30 * u, fontWeight: 600 }}>{s.url}</div>
        </Rise>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- brand mark
export const BrandMark: React.FC<{ brand: StudioProps["brand"]; t: Theme; big?: boolean }> = ({ brand, t, big }) => {
  const { u } = useLayout();
  if (brand.logo) {
    const lh = (big ? 150 : 72) * u;
    const aspect = brand.logoW && brand.logoH ? brand.logoW / brand.logoH : 1;
    return <Img src={staticFile(brand.logo)} style={{ height: lh, width: lh * aspect, objectFit: "contain" }} />;
  }
  if (brand.name) {
    return <div style={{ fontSize: (big ? 44 : 28) * u, fontWeight: 800, color: t.ink, letterSpacing: -0.5 * u }}>{brand.name}</div>;
  }
  return null;
};

export const BLOCKS: Record<SceneProps["type"], React.FC<BlockProps>> = {
  title: TitleBlock,
  section: SectionBlock,
  bullets: BulletsBlock,
  image: ImageBlock,
  animate: AnimateBlock,
  clip: ClipBlock,
  logos3d: Logos3DBlock,
  product: ProductBlock,
  stat: StatBlock,
  steps: StepsBlock,
  compare: CompareBlock,
  quote: QuoteBlock,
  cta: CtaBlock,
  checklist: ChecklistBlock,
  notifications: NotificationsBlock,
  toggles: TogglesBlock,
  graph: GraphBlock,
  word: WordBlock,
  countdown: CountdownBlock,
};
