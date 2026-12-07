// "Effect" scenes: short, punchy motion moments that need no person on screen.
// checklist, notifications, toggles, graph, word (slam / strike / confetti / neon / stamp), countdown.
// Our own designs, built on the studio's theme, units and timing helpers.
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, interpolateColors, random, spring, staticFile, useCurrentFrame } from "remotion";
import type { BlockProps } from "./blocks";
import { Frame, Heading } from "./blocks";
import { pad, revealAt, Rise, useLayout } from "./ui";

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** the studio's smooth curve, usable inside loops (not a hook) */
const sp = (frame: number, delay: number, fps: number, dur = 30) =>
  spring({ frame: frame - delay, fps, config: { damping: 200 }, durationInFrames: dur });

const Card: React.FC<{ t: BlockProps["t"]; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, children, style }) => {
  const { u } = useLayout();
  return (
    <div
      style={{
        background: t.panel,
        border: `${2 * u}px solid ${t.hair}`,
        borderRadius: 32 * u,
        boxShadow: `0 ${18 * u}px ${50 * u}px ${t.shadow}`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

// ---------------------------------------------------------------- checklist: each task spins, then ticks
const Tick: React.FC<{ p: number; size: number; color: string }> = ({ p, size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", inset: 0 }}>
    <path d="M6.5 12.5 L10.4 16.4 L17.8 8.6" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={18} strokeDashoffset={18 * (1 - p)} />
  </svg>
);

export const ChecklistBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, fps } = useLayout();
  const f = useCurrentFrame();
  const items = s.items ?? [];
  const dot = 64 * u;
  const doneAt = items.map((_, i) => revealAt(s, i, items.length) + 14);
  const progress = doneAt.reduce((a, at) => a + sp(f, at, fps, 20), 0) / Math.max(1, items.length);
  return (
    <Frame>
      <Heading s={s} t={t} accent={accent} size={portrait ? 70 : 68} />
      <Rise delay={6} dy={30}>
        <Card t={t} style={{ padding: `${14 * u}px ${40 * u}px ${34 * u}px`, maxWidth: portrait ? undefined : 1280 * u }}>
          {items.map((it, i) => {
            const at = doneAt[i];
            const appear = sp(f, 8 + i * 4, fps, 24);
            const working = f >= at - 16 && f < at + 2;
            const done = sp(f, at, fps, 14);
            const check = interpolate(f, [at + 2, at + 12], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 28 * u,
                  padding: `${22 * u}px 0`,
                  borderTop: i ? `${2 * u}px solid ${t.hair}` : undefined,
                  opacity: appear,
                  transform: `translateX(${(1 - appear) * 30 * u}px)`,
                }}
              >
                <div style={{ position: "relative", width: dot, height: dot, flexShrink: 0 }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `${4 * u}px solid ${t.hair}` }} />
                  {working ? (
                    <svg width={dot} height={dot} viewBox="0 0 24 24" style={{ position: "absolute", inset: 0, transform: `rotate(${f * 16}deg)` }}>
                      <circle cx={12} cy={12} r={10.4} fill="none" stroke={accent} strokeWidth={2.6} strokeLinecap="round" strokeDasharray="17 100" />
                    </svg>
                  ) : null}
                  <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: accent, transform: `scale(${done})`, boxShadow: `0 0 ${26 * u * done}px ${accent}77` }} />
                  {f >= at ? <Tick p={check} size={dot} color={t.onAccent} /> : null}
                </div>
                <div style={{ fontSize: 46 * u, fontWeight: 600, lineHeight: 1.25, color: interpolateColors(done, [0, 1], [t.muted, t.ink]) }}>{it}</div>
              </div>
            );
          })}
          <div style={{ marginTop: 12 * u, height: 10 * u, borderRadius: 99, background: t.hair, overflow: "hidden" }}>
            <div style={{ width: `${progress * 100}%`, height: "100%", background: accent, borderRadius: 99 }} />
          </div>
        </Card>
      </Rise>
    </Frame>
  );
};

// ---------------------------------------------------------------- notifications: banners pop in, newest on top
export const NotificationsBlock: React.FC<BlockProps> = ({ s, t, accent, brand }) => {
  const { u, portrait, fps } = useLayout();
  const f = useCurrentFrame();
  const items = s.items ?? [];
  const app = s.app ?? brand.name ?? "Messages";
  const useLogo = !s.app && Boolean(brand.logo);
  const H = (portrait ? 196 : 172) * u;
  const gap = 22 * u;
  const icon = (portrait ? 104 : 96) * u;
  const ps = items.map((_, i) => sp(f, revealAt(s, i, items.length), fps, 20));
  return (
    <Frame gap={44}>
      {s.title ? <Heading s={s} t={t} accent={accent} size={portrait ? 66 : 64} /> : null}
      <div style={{ position: "relative", height: items.length * (H + gap), width: "100%", maxWidth: portrait ? undefined : 1200 * u }}>
        {items.map((it, i) => {
          const p = ps[i];
          if (p <= 0.001) return null;
          const slot = ps.slice(i + 1).reduce((a, b) => a + b, 0); // newer banners push this one down
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: slot * (H + gap),
                height: H,
                display: "flex",
                alignItems: "center",
                gap: 30 * u,
                padding: `0 ${36 * u}px`,
                borderRadius: 44 * u,
                background: `${t.panel}F0`,
                border: `${2 * u}px solid ${t.hair}`,
                boxShadow: `0 ${16 * u}px ${44 * u}px ${t.shadow}, 0 0 ${50 * u}px ${accent}22`,
                opacity: p,
                transform: `translateY(${(1 - p) * -46 * u}px) scale(${0.92 + 0.08 * p})`,
              }}
            >
              <div
                style={{
                  width: icon,
                  height: icon,
                  borderRadius: icon * 0.26,
                  flexShrink: 0,
                  overflow: "hidden",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: useLogo ? "#FFFFFF" : `linear-gradient(145deg, ${accent}, ${t.accent2})`,
                  color: "#FFFFFF",
                  fontSize: icon * 0.5,
                  fontWeight: 800,
                }}
              >
                {useLogo ? <Img src={staticFile(brand.logo!)} style={{ width: "78%", height: "78%", objectFit: "contain" }} /> : app.trim().charAt(0).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 20 * u }}>
                  <div style={{ fontSize: 36 * u, fontWeight: 700, color: t.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{app}</div>
                  <div style={{ fontSize: 28 * u, color: t.muted, flexShrink: 0 }}>now</div>
                </div>
                <div
                  style={{
                    fontSize: 38 * u,
                    color: t.soft,
                    lineHeight: 1.28,
                    marginTop: 4 * u,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {it}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

// ---------------------------------------------------------------- toggles: settings switches flip on, one per line
export const TogglesBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, fps } = useLayout();
  const f = useCurrentFrame();
  const items = s.items ?? [];
  const tw = 128 * u;
  const th = 74 * u;
  const knob = th - 14 * u;
  return (
    <Frame>
      <Heading s={s} t={t} accent={accent} size={portrait ? 70 : 68} />
      <Rise delay={6} dy={30}>
        <Card t={t} style={{ padding: `${8 * u}px ${40 * u}px`, maxWidth: portrait ? undefined : 1240 * u }}>
          {items.map((it, i) => {
            const appear = sp(f, 8 + i * 4, fps, 24);
            const on = sp(f, revealAt(s, i, items.length) + 10, fps, 14);
            const squash = Math.sin(on * Math.PI) * 18 * u; // the knob stretches while it travels
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 30 * u,
                  padding: `${28 * u}px 0`,
                  borderTop: i ? `${2 * u}px solid ${t.hair}` : undefined,
                  opacity: appear,
                }}
              >
                <div style={{ fontSize: 46 * u, fontWeight: 600, lineHeight: 1.25, color: interpolateColors(on, [0, 1], [t.muted, t.ink]) }}>{it}</div>
                <div
                  style={{
                    position: "relative",
                    width: tw,
                    height: th,
                    borderRadius: 99,
                    flexShrink: 0,
                    background: interpolateColors(on, [0, 1], [t.hair, accent]),
                    boxShadow: on > 0.5 ? `0 0 ${30 * u * on}px ${accent}66` : undefined,
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: 7 * u,
                      left: 7 * u + on * (tw - knob - 14 * u) - (on > 0.5 ? squash : 0),
                      width: knob + squash,
                      height: knob,
                      borderRadius: 99,
                      background: "#FFFFFF",
                      boxShadow: `0 ${4 * u}px ${12 * u}px rgba(0,0,0,0.25)`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </Card>
      </Rise>
    </Frame>
  );
};

// ---------------------------------------------------------------- graph: a line climbs while the number counts up
const parseNum = (v?: string) => {
  const m = (v ?? "").trim().match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!m) return null;
  const num = parseFloat(m[2].replace(/,/g, ""));
  if (Number.isNaN(num)) return null;
  return { pre: m[1], num, dec: (m[2].split(".")[1] ?? "").length, suf: m[3], comma: m[2].includes(",") };
};

export const GraphBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, width } = useLayout();
  const f = useCurrentFrame();
  const to = parseNum(s.to);
  const from = parseNum(s.from) ?? { pre: to?.pre ?? "", num: 0, dec: to?.dec ?? 0, suf: to?.suf ?? "", comma: false };
  const start = s.leadFrames + 10;
  const len = Math.max(60, Math.min(110, (s.voiceFrames || 90) * 0.6));
  const p = interpolate(f, [start, start + len], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  let shown = s.to ?? "";
  if (to) {
    const n = from.num + (to.num - from.num) * p;
    let txt = n.toFixed(to.dec);
    if (to.comma) txt = Number(txt).toLocaleString("en-US", { minimumFractionDigits: to.dec, maximumFractionDigits: to.dec });
    shown = `${to.pre}${txt}${to.suf}`;
  }
  const up = !to || to.num >= from.num;
  const cardW = portrait ? width - 2 * pad(u, portrait) : 1320 * u;
  const W = cardW - 2 * 52 * u;
  const H = (portrait ? 520 : 340) * u;
  const N = 48;
  const yAt = (x: number) => {
    const base = up ? 0.1 + 0.8 * Math.pow(x, 1.6) : 0.9 - 0.8 * Math.pow(x, 1.6);
    const wiggle = (0.035 * Math.sin(x * 11 + 1.3) + 0.02 * Math.sin(x * 23 + 0.4)) * (1 - x * 0.7);
    return H - Math.min(0.97, Math.max(0.03, base + wiggle)) * H;
  };
  const pts: [number, number][] = [];
  for (let j = 0; j <= N; j++) {
    const x = j / N;
    if (x > p) break;
    pts.push([x * W, yAt(x)]);
  }
  pts.push([p * W, yAt(p)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${(p * W).toFixed(1)} ${H} L0 ${H} Z`;
  const [tx, ty] = pts[pts.length - 1];
  const pulse = 0.5 + 0.5 * Math.sin(f / 5);
  return (
    <Frame gap={40}>
      <Heading s={s} t={t} accent={accent} size={portrait ? 66 : 62} />
      <Rise delay={6} dy={30}>
        <Card t={t} style={{ width: cardW, padding: `${40 * u}px ${52 * u}px ${46 * u}px`, borderRadius: 40 * u, background: `linear-gradient(160deg, ${t.panel}, ${t.panel}D8)` }}>
          {s.label ? <div style={{ fontSize: 38 * u, fontWeight: 600, color: t.soft }}>{s.label}</div> : null}
          <div style={{ fontSize: (portrait ? 150 : 132) * u, fontWeight: 800, color: accent, lineHeight: 1.05, letterSpacing: -5 * u, fontVariantNumeric: "tabular-nums" }}>{shown}</div>
          <svg width={W} height={H} style={{ display: "block", marginTop: 26 * u, overflow: "visible" }}>
            <defs>
              <linearGradient id={`ga-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity={0.38} />
                <stop offset="100%" stopColor={accent} stopOpacity={0} />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75, 1].map((g) => (
              <line key={g} x1={0} x2={W} y1={H * g} y2={H * g} stroke={t.hair} strokeWidth={2 * u} strokeDasharray={`${8 * u} ${10 * u}`} />
            ))}
            {p > 0 ? (
              <>
                <path d={area} fill={`url(#ga-${s.id})`} />
                <path d={line} fill="none" stroke={accent} strokeWidth={8 * u} strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 ${10 * u}px ${accent}99)` }} />
                <circle cx={tx} cy={ty} r={(14 + pulse * 16) * u} fill={accent} opacity={0.22} />
                <circle cx={tx} cy={ty} r={13 * u} fill={accent} stroke={t.panel} strokeWidth={5 * u} />
              </>
            ) : null}
          </svg>
        </Card>
      </Rise>
      {s.note ? (
        <Rise delay={start + 20}>
          <div style={{ fontSize: 32 * u, color: t.soft, lineHeight: 1.4 }}>{s.note}</div>
        </Rise>
      ) : null}
    </Frame>
  );
};

// ---------------------------------------------------------------- word: one big word with a style
const CONFETTI = ["#FFD60A", "#22C55E", "#3B82F6", "#F43F5E", "#FFFFFF"];

const Confetti: React.FC<{ hit: number; from: number; to: number; colors: string[] }> = ({ hit, from, to, colors }) => {
  const { u, width, height } = useLayout();
  const f = useCurrentFrame();
  const dt = f - hit;
  if (dt < 0) return null;
  const out: React.ReactNode[] = [];
  for (let i = from; i < to; i++) {
    const a = random(`a${i}`) * Math.PI * 2;
    const speed = (18 + random(`s${i}`) * 46) * u;
    const vx = Math.cos(a) * speed;
    const vy = Math.sin(a) * speed - 16 * u;
    const k = 1 - Math.exp(-dt / 11);
    const x = width / 2 + vx * 11 * k;
    const y = height / 2 + vy * 11 * k + 0.28 * u * dt * dt;
    const op = interpolate(dt, [40, 75], [1, 0], CLAMP);
    const w = (16 + random(`w${i}`) * 16) * u;
    out.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: w,
          height: w * 0.5,
          background: colors[i % colors.length],
          opacity: op,
          borderRadius: 2 * u,
          transform: `rotate(${random(`r${i}`) * 360 + dt * (random(`v${i}`) - 0.5) * 30}deg) scaleY(${Math.cos(dt * 0.3 + i)})`,
        }}
      />,
    );
  }
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{out}</AbsoluteFill>;
};

export const WordBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, width } = useLayout();
  const f = useCurrentFrame();
  const style = s.style ?? "slam";
  const word = style === "stamp" ? (s.word ?? "").toUpperCase() : s.word ?? "";
  const avail = width - 2 * pad(u, portrait);
  const hit = s.leadFrames + 4;
  const font = t.headFont;

  // camera shake on impact (slam, confetti, stamp)
  const shakeOn = style === "slam" || style === "confetti" || style === "stamp";
  const sh = shakeOn && f >= hit ? Math.exp(-(f - hit) / 5) * (style === "stamp" ? 0.6 : 1) : 0;
  const shake = `translate(${sh * 18 * u * Math.sin((f - hit) * 2.1)}px, ${sh * 14 * u * Math.cos((f - hit) * 2.7)}px)`;

  let body: React.ReactNode;
  let subDelay = hit + 14;
  if (style === "neon") {
    const size = Math.min((portrait ? 250 : 280) * u, avail / Math.max(1, word.length * 0.62));
    const flicker = [1, 0, 1, 1, 0, 0, 1, 1, 1];
    body = (
      <div style={{ fontFamily: font, fontSize: size, fontWeight: 700, letterSpacing: 4 * u, whiteSpace: "pre", lineHeight: 1.1 }}>
        {word.split("").map((ch, i) => {
          const ti = hit + i * 3;
          const lit = f < ti ? 0 : f - ti < flicker.length ? flicker[f - ti] : 0.93 + 0.07 * Math.sin(f * 0.7 + i * 1.7);
          return (
            <span
              key={i}
              style={{
                color: lit ? "#FFFFFF" : `${accent}30`,
                opacity: lit ? lit : 1,
                textShadow: lit ? `0 0 ${6 * u}px #FFFFFF, 0 0 ${18 * u}px ${accent}, 0 0 ${42 * u}px ${accent}, 0 0 ${90 * u}px ${accent}` : "none",
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
    );
    subDelay = hit + word.length * 3 + 10;
  } else if (style === "strike") {
    const size = Math.min((portrait ? 260 : 300) * u, avail / Math.max(1, word.length * 0.64));
    const wipe = interpolate(f, [hit - 6, hit + 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    const strikeAt = hit + 26;
    const cross = interpolate(f, [strikeAt, strikeAt + 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    body = (
      <div style={{ position: "relative", display: "inline-block" }}>
        <div
          style={{
            fontFamily: font,
            fontSize: size,
            fontWeight: 800,
            color: t.ink,
            letterSpacing: -0.03 * size,
            lineHeight: 1.05,
            whiteSpace: "nowrap",
            clipPath: `inset(-10% ${(1 - wipe) * 100}% -10% 0)`,
            opacity: 1 - 0.5 * cross,
          }}
        >
          {word}
        </div>
        <div
          style={{
            position: "absolute",
            left: "-4%",
            width: "108%",
            top: "50%",
            height: size * 0.09,
            background: accent,
            borderRadius: size * 0.05,
            transform: `translateY(-50%) rotate(-4deg) scaleX(${cross})`,
            transformOrigin: "0% 50%",
            boxShadow: `0 0 ${20 * u}px ${accent}66`,
          }}
        />
      </div>
    );
    subDelay = strikeAt + 12;
  } else if (style === "stamp") {
    const size = Math.min((portrait ? 190 : 210) * u, (avail * 0.8) / Math.max(1, word.length * 0.7));
    const k = interpolate(f, [hit - 6, hit], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
    body = (
      <div
        style={{
          display: "inline-block",
          fontFamily: font,
          fontSize: size,
          fontWeight: 900,
          letterSpacing: 0.04 * size,
          lineHeight: 1,
          color: accent,
          border: `${14 * u}px solid ${accent}`,
          borderRadius: 26 * u,
          padding: `${18 * u}px ${44 * u}px`,
          opacity: 0.94 * k,
          transform: `rotate(-9deg) scale(${3 - 2 * k})`,
          filter: k < 1 ? `blur(${(1 - k) * 12 * u}px)` : undefined,
          whiteSpace: "nowrap",
        }}
      >
        {word}
      </div>
    );
  } else {
    // slam (and confetti): the word falls onto the screen and settles
    const size = Math.min((portrait ? 280 : 340) * u, avail / Math.max(1, word.length * 0.66));
    const k = interpolate(f, [hit - 7, hit], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
    const settle = f >= hit ? 1 + 0.05 * Math.exp(-(f - hit) / 4) * Math.cos((f - hit) * 0.9) : 1;
    const ring = interpolate(f, [hit, hit + 20], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    body = (
      <div style={{ position: "relative", display: "inline-block" }}>
        {f >= hit && style === "slam" ? (
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              width: size * 3.2,
              height: size * 3.2,
              marginLeft: -size * 1.6,
              marginTop: -size * 1.6,
              borderRadius: "50%",
              border: `${10 * u}px solid ${accent}`,
              opacity: 1 - ring,
              transform: `scale(${0.2 + ring})`,
            }}
          />
        ) : null}
        <div
          style={{
            position: "relative",
            fontFamily: font,
            fontSize: size,
            fontWeight: 800,
            color: style === "confetti" ? accent : t.ink,
            letterSpacing: -0.03 * size,
            lineHeight: 1.05,
            whiteSpace: "nowrap",
            opacity: k,
            transform: `scale(${(2.4 - 1.4 * k) * settle})`,
            filter: k < 1 ? `blur(${(1 - k) * 18 * u}px)` : undefined,
          }}
        >
          {word}
        </div>
      </div>
    );
  }

  const n = 140;
  const colors = [accent, t.accent2, ...CONFETTI];
  const dim = style === "neon" ? interpolate(f, [0, 12], [0, 0.82], CLAMP) : 0;
  return (
    <AbsoluteFill>
      {dim ? <AbsoluteFill style={{ background: `rgba(6,3,14,${dim})` }} /> : null}
      <AbsoluteFill style={{ transform: shake }}>
        {style === "confetti" ? <Confetti hit={hit} from={0} to={n / 2} colors={colors} /> : null}
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: `0 ${pad(u, portrait)}px` }}>
          {body}
          {s.subtitle ? (
            <Rise delay={subDelay} style={{ marginTop: 34 * u }}>
              <div
                style={{
                  fontFamily: style === "strike" ? font : undefined,
                  fontSize: (style === "strike" ? 84 : 48) * u,
                  fontWeight: style === "strike" ? 800 : 600,
                  color: style === "strike" ? accent : style === "neon" ? "#F3EEFF" : t.soft,
                  lineHeight: 1.25,
                }}
              >
                {s.subtitle}
              </div>
            </Rise>
          ) : null}
        </AbsoluteFill>
        {style === "confetti" ? <Confetti hit={hit} from={n / 2} to={n} colors={colors} /> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- countdown: a flip clock counts down, then the title lands
export const COUNTDOWN_STEP = 24; // frames per number (keep in sync with studio/lib/timeline.mjs)

export const CountdownBlock: React.FC<BlockProps> = ({ s, t, accent }) => {
  const { u, portrait, fps } = useLayout();
  const f = useCurrentFrame();
  const n = s.count ?? 3;
  const per = COUNTDOWN_STEP;
  const flipLen = 10;
  const start = s.leadFrames;
  const rel = f - start;
  const k = Math.max(0, Math.min(n - 1, Math.floor(rel / per)));
  const q = rel < 0 || k === 0 ? 1 : Math.min(1, (rel - k * per) / flipLen);
  const cur = n - k;
  const prev = k === 0 ? n : n - k + 1;
  const end = start + n * per;
  // with a title the clock clears for it; without one the last number stays
  const out = s.title ? interpolate(f, [end, end + 12], [1, 0], { ...CLAMP, easing: Easing.in(Easing.cubic) }) : 1;
  const appear = sp(f, 0, fps, 18);

  const digits = String(n).length;
  const cw = (portrait ? 400 : 340) * u * (digits > 1 ? 1.45 : 1);
  const ch = (portrait ? 500 : 430) * u;
  const r = 30 * u;
  const cardTop = t.ink;
  const ink = t.bg;
  const half = (v: number, top: boolean, extra?: React.CSSProperties) => (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: top ? 0 : ch / 2,
        width: cw,
        height: ch / 2,
        overflow: "hidden",
        background: top ? `linear-gradient(180deg, ${cardTop}, ${cardTop}EE)` : cardTop,
        borderRadius: top ? `${r}px ${r}px 0 0` : `0 0 ${r}px ${r}px`,
        backfaceVisibility: "hidden",
        ...extra,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: top ? 0 : -ch / 2,
          width: cw,
          height: ch,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: ch * 0.78,
          fontWeight: 800,
          color: ink,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: -0.04 * ch,
        }}
      >
        {v}
      </div>
    </div>
  );
  const topAngle = -90 * Math.min(1, q * 2);
  const botAngle = 90 * (1 - Math.max(0, (q - 0.5) * 2));
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: `0 ${pad(u, portrait)}px` }}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: out * appear, transform: `scale(${(0.9 + 0.1 * appear) * (0.85 + 0.15 * out)})` }}>
        {s.eyebrow ? (
          <div style={{ fontSize: 34 * u, letterSpacing: 6 * u, textTransform: "uppercase", color: accent, fontWeight: 700, marginBottom: 40 * u }}>{s.eyebrow}</div>
        ) : null}
        <div style={{ position: "relative", width: cw, height: ch, perspective: 1600 * u, boxShadow: `0 ${30 * u}px ${80 * u}px ${t.shadow}, 0 0 ${80 * u}px ${accent}33`, borderRadius: r }}>
          {half(cur, true)}
          {half(prev, false)}
          {q < 0.5 ? half(prev, true, { transform: `rotateX(${topAngle}deg)`, transformOrigin: "50% 100%" }) : null}
          {q >= 0.5 ? half(cur, false, { transform: `rotateX(${botAngle}deg)`, transformOrigin: "50% 0%" }) : null}
          <div style={{ position: "absolute", left: 0, right: 0, top: ch / 2 - 2 * u, height: 4 * u, background: "rgba(0,0,0,0.35)" }} />
        </div>
        <div style={{ display: "flex", gap: 14 * u, marginTop: 44 * u }}>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} style={{ width: 16 * u, height: 16 * u, borderRadius: "50%", background: i < (rel >= 0 ? k + 1 : 0) ? accent : t.hair }} />
          ))}
        </div>
      </AbsoluteFill>
      {s.title ? (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", padding: `0 ${pad(u, portrait)}px` }}>
          {(() => {
            const kk = interpolate(f, [end + 2, end + 9], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
            const settle = f >= end + 9 ? 1 + 0.04 * Math.exp(-(f - end - 9) / 4) * Math.cos((f - end - 9) * 0.9) : 1;
            return (
              <div style={{ opacity: kk, transform: `scale(${(1.8 - 0.8 * kk) * settle})`, filter: kk < 1 ? `blur(${(1 - kk) * 14 * u}px)` : undefined }}>
                <div style={{ fontFamily: t.headFont, fontSize: (portrait ? 110 : 128) * u, fontWeight: 800, color: t.ink, lineHeight: 1.05, letterSpacing: -3 * u }}>{s.title}</div>
              </div>
            );
          })()}
          {s.subtitle ? (
            <Rise delay={end + 20} style={{ marginTop: 30 * u }}>
              <div style={{ fontSize: 46 * u, color: t.soft, lineHeight: 1.35 }}>{s.subtitle}</div>
            </Rise>
          ) : null}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
