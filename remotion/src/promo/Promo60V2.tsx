// Promo60V2.tsx — the problem → solution cut of Promo60 (the original stays intact, AGENTS.md hard rule 4).
// Arc: the problem (the customer's goal, and what is in the way) → the turn (the product and its promise) →
// the solution (the product in the center, four parts around it) → features → the product in action →
// how it works (the steps) → call to action.
// Brand and copy are props, as in Promo60. The default copy is placeholder text: replace every line.
// Titles and subtitles render in Title Case (titleCase.ts); messages, chips, and labels do not.
// Connector lines are drawn before boxes, and boxes have solid fills, so no line crosses a label.
//   node tools/broll.mjs remotion Promo60V2 remotion/src/promo/promo60v2.beats.json --scale=0.5 \
//     --props=<instance>/promo60v2.props.json --bed=bed-lydian-60 --bed-db=0 --name=<instance>-promo60v2

import React from "react";
import { useBrandFonts } from "../load-fonts";
import { BK, DesignStage, Look, SplitText, Svg, Typed, useT } from "../kit/react";
import SHEET from "./promo60v2.beats.json";
import type { BeatSheet } from "../../../kit/src";
import { PROMO60_DEFAULTS, type PromoBrand } from "./Promo60";
import { titleCase as TC } from "./titleCase";

const B = BK.beats(SHEET as BeatSheet);
export const PROMO60V2_FPS = SHEET.fps;
export const PROMO60V2_FRAMES = Math.round(SHEET.duration * SHEET.fps);

// One group of keys per scene. The key names are a stable contract for instance files; the comments say what each group shows.
export type PromoV2Copy = {
  // Scene 1, the problem: two pain lines, a sub line, up to eight pain chips, and the label on the stalled bar.
  painLead: string; painHit: string; painSub: string; clutter: string[]; stuckLabel: string;
  // Scene 2, the turn: the product, then its promise.
  turnA: string; turnB: string;
  // Scene 3, the solution: the product in the center (lead), up to four parts around it (team), a sub line, then the one-line takeaway.
  teamTitle: string; team: string[]; lead: string; teamSub: string; oneLine: string;
  // Scene 3b, features: up to five tiles, one per `feat` cue in the beat sheet. An icon is one of the five drawings below; "more" draws a dashed tile.
  featuresTitle: string; features: { label: string; icon: "video" | "email" | "community" | "rewards" | "more" }[]; featuresSub: string;
  // Scene 4, the product in action: a request (owner*) and a typed reply from the product (lead, agent*), then a result line.
  // agentBadge is the text in the reply avatar; empty uses the first letter of lead.
  chatTitle: string; channel: string; ownerName: string; ownerMsg: string; agentBadge: string; agentMsg: string; agentDone: string;
  // Scene 5, how it works: up to six steps, the badge on the last step, and a note.
  proofTitle: string; steps: string[]; proofNote: string; mergedLabel: string;
  // Scene 6, call to action: the brand name, a promise line, an optional note, a button, and an optional URL.
  ctaSub: string; ctaNote: string; ctaButton: string; ctaUrl: string;
};
export type PromoV2Props = { brand: PromoBrand; copy: PromoV2Copy };

export const PROMO60V2_DEFAULTS: PromoV2Props = {
  brand: PROMO60_DEFAULTS.brand,
  copy: {
    painLead: "Your customer's goal, in one line.", painHit: "The big problem.",
    painSub: "First pain. Second pain. Third pain.",
    clutter: ["pain point one", "pain point two", "pain point three", "pain point four", "pain point five", "pain point six", "pain point seven", "pain point eight"],
    stuckLabel: "stuck",
    turnA: "Meet Your Product", turnB: "Your one-line promise.",
    teamTitle: "How it fits together.", team: ["Part one", "Part two", "Part three", "Part four"], lead: "Your Product",
    teamSub: "One line on how the parts work together.", oneLine: "The one thing to remember.",
    featuresTitle: "What you get",
    features: [{ label: "Feature one", icon: "video" }, { label: "Feature two", icon: "email" }, { label: "Feature three", icon: "community" }, { label: "Feature four", icon: "rewards" }, { label: "And more", icon: "more" }],
    featuresSub: "One line that ties your features together.",
    chatTitle: "See it in action.", channel: "#your-channel", ownerName: "Customer", ownerMsg: "A request your customer would make.",
    agentBadge: "", agentMsg: "Your product's answer goes here. Keep it to one or two short lines.", agentDone: "Done. Your result here.",
    proofTitle: "How it works, step by step.", steps: ["Step one", "Step two", "Step three", "Step four", "Step five", "Step six"],
    proofNote: "One line on why customers can trust it.", mergedLabel: "done",
    ctaSub: "Your one-line promise.", ctaNote: "", ctaButton: "Your call to action", ctaUrl: "",
  },
};

const SANS = BK.FONT.sans, MONO = BK.FONT.mono, W = 1920;
const FULL: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: 1920, height: 1080 };

// Seams come from the beat sheet: each seam cue names its kind ("seam": "blockWipe"), so picture and sound
// agree, and the kinds vary (house rule: never the same seam twice in a row; no single default seam).
type SeamCue = { id: string; t: number; seam?: string };
function seamFor(t: number, id: string, b: PromoBrand) {
  const cue = (SHEET.cues as SeamCue[]).find((c) => c.id === id)!;
  const kind = (cue.seam ?? "dissolve") as BK.SeamKind, dur = BK.SEAM_DUR[kind];
  const p = BK.seg(t, cue.t, cue.t + dur);
  const s = BK.seamAt(kind, p, { colors: { accent: b.accent, accent2: b.accent2, bg: b.bg, raised: b.raised }, cx: 960, cy: 560, seed: 4 });
  // Seams that cut under cover (blockWipe, iris, glow, dissolve): outgoing hides after the cut, incoming before it.
  const out = s.cut > 0 && p >= s.cut ? BK.merge(s.out, { opacity: 0 }) : s.out;
  const inn = s.cut > 0 && p < s.cut ? BK.merge(s.in, { opacity: 0 }) : s.in;
  return { out, in: inn, bar: s.overlay ? <Svg nodes={[s.overlay]} /> : null };
}

// Blend two #RRGGBB colors: k = 0 → a, 1 → b.
function mixHex(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), Bc = p(b);
  return "#" + A.map((v, i) => Math.round(v + (Bc[i] - v) * BK.clamp(k)).toString(16).padStart(2, "0")).join("");
}

const BrandBg: React.FC<{ t: number; b: PromoBrand; calm: number }> = ({ t, b, calm }) => {
  const gx = 1300 + 140 * Math.sin(t * 0.21), gy = 380 + 60 * Math.cos(t * 0.17);
  const wave = (y: number, amp: number, len: number, speed: number) => {
    const pts: string[] = [];
    for (let x = -20; x <= 1940; x += 20) pts.push(`${x},${(y + amp * Math.sin((x / len) * Math.PI * 2 + t * speed)).toFixed(1)}`);
    return pts.join(" ");
  };
  // calm 0 → the pain scene: warm, dim glow. calm 1 → the brand's accent glow.
  const glow = mixHex(b.warm, b.accent, calm);
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <radialGradient id="bgGlow" cx={gx / 1920} cy={gy / 1080} r="0.55"><stop offset="0%" stopColor={glow} stopOpacity={0.08 + 0.08 * calm} /><stop offset="100%" stopColor={b.bg} stopOpacity={0} /></radialGradient>
        <linearGradient id="bgFade" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={b.bg} stopOpacity={0} /><stop offset="100%" stopColor={b.bg} stopOpacity={0.9} /></linearGradient>
      </defs>
      <rect width={1920} height={1080} fill={b.bg} />
      <rect width={1920} height={1080} fill="url(#bgGlow)" />
      {Array.from({ length: 13 }, (_, i) => <line key={`v${i}`} x1={i * 160} y1={0} x2={i * 160} y2={1080} stroke={b.border} strokeOpacity={0.35} strokeWidth={1} />)}
      {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 160} x2={1920} y2={i * 160} stroke={b.border} strokeOpacity={0.35} strokeWidth={1} />)}
      <rect width={1920} height={1080} fill="url(#bgFade)" />
      <g opacity={0.35 + 0.65 * calm}>
        <polyline points={wave(968, 7, 520, 0.55)} fill="none" stroke={b.accent} strokeOpacity={0.28} strokeWidth={1.5} />
        <polyline points={wave(998, 9, 680, -0.42)} fill="none" stroke={b.accent2} strokeOpacity={0.18} strokeWidth={1.5} />
        <polyline points={wave(1030, 11, 860, 0.33)} fill="none" stroke={b.accent} strokeOpacity={0.12} strokeWidth={1.5} />
      </g>
    </svg>
  );
};

const Beacon: React.FC<{ t: number; t0: number; cx: number; cy: number; color: string; period?: number; grow?: number }> = ({ t, t0, cx, cy, color, period = 1.6, grow = 260 }) => {
  if (t < t0) return null;
  const rings = [0, 1, 2].map((i) => BK.pulseRing(cx, cy, BK.frac((t - t0) / period + i / 3), { r0: 14, grow, color, width: 2, alpha: 0.55 }));
  return <Svg nodes={rings} />;
};

const Title: React.FC<{ t: number; at: number; text: string; color: string; top?: number; size?: number; center?: boolean }> = ({ t, at, text, color, top = 140, size = 64, center }) => (
  <div style={{ position: "absolute", left: center ? 0 : 160, width: center ? 1920 : undefined, textAlign: center ? "center" : undefined, top }}>
    <SplitText text={text} t={t} t0={at} kind="rise" step={0.06} style={{ fontFamily: SANS, fontSize: size, fontWeight: 600, letterSpacing: "-0.02em", color }} />
  </div>
);

export const Promo60V2: React.FC<Partial<PromoV2Props>> = (props) => {
  useBrandFonts();
  const t = useT();
  const b = { ...PROMO60V2_DEFAULTS.brand, ...(props.brand ?? {}) };
  const c = { ...PROMO60V2_DEFAULTS.copy, ...(props.copy ?? {}) };
  const S = ["seam1", "seam2", "seam3", "seam4", "seam5", "seam6"].map((id) => seamFor(t, id, b));
  const win = (a: number, z: number) => t >= a - 0.05 && t <= z + 1.1;
  const card: React.CSSProperties = { position: "absolute", background: b.raised, border: `1px solid ${b.border}`, borderRadius: 18, boxShadow: `0 24px 60px ${BK.rgba("#000000", 0.35)}` };
  const calm = BK.easeInOut(BK.seg(t, B("seam1"), B("turn-a") + 0.6));

  // ---- Scene 1: the problem ------------------------------------------------------------------
  const spots: [number, number, number][] = [[1290, 250, -4], [1540, 300, 3], [1330, 390, 2], [1600, 450, -3], [1280, 540, 3], [1500, 600, -2], [1320, 700, -3], [1590, 750, 4]];
  const barK = Math.min(0.62, 0.62 * BK.houseOut(BK.seg(t, B("bar"), B("bar") + 1.6)));
  const stuck = t >= B("stuck");
  const s1 = win(0, B("seam1")) ? (
    <Look look={S[0].out} style={FULL}>
      <div style={{ position: "absolute", left: 160, top: 300, width: 1080 }}>
        <SplitText text={TC(c.painLead)} t={t} t0={B("pain-lead")} kind="rise" step={0.06} style={{ fontFamily: SANS, fontSize: 52, fontWeight: 600, letterSpacing: "-0.02em", color: b.text, lineHeight: 1.15 }} />
        <div style={{ marginTop: 26 }}>
          <SplitText text={TC(c.painHit)} t={t} t0={B("pain-hit")} kind="rise" step={0.08} style={{ fontFamily: SANS, fontSize: 96, fontWeight: 600, letterSpacing: "-0.03em", color: b.warm }} />
        </div>
        <div style={{ marginTop: 34 }}>
          <SplitText text={TC(c.painSub)} t={t} t0={B("pain-sub")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 34, color: b.muted }} />
        </div>
      </div>
      {c.clutter.slice(0, 8).map((label, i) => {
        const at = B("clutter") + i * 0.22, [x, y, rot] = spots[i];
        const jam = stuck ? 2.2 * Math.sin((t - B("stuck")) * 26 + i) * Math.exp(-(t - B("stuck")) * 2.2) : 0;
        return (
          <Look key={i} look={BK.life(t, { at, enter: "pop", idle: "sway", seed: 50 + i, idleStrength: 0.7 })} style={{ position: "absolute", left: x + jam, top: y, transform: `rotate(${rot}deg)` }}>
            <span style={{ fontFamily: MONO, fontSize: 26, color: b.text, background: b.raised, padding: "12px 22px", borderRadius: 12, border: `1px solid ${BK.rgba(b.warm, 0.45)}`, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 12 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: b.warm }} />{label}
            </span>
          </Look>
        );
      })}
      <div style={{ position: "absolute", left: 1280, top: 860, width: 560, opacity: BK.seg(t, B("bar") - 0.2, B("bar") + 0.2) }}>
        <div style={{ height: 14, borderRadius: 7, background: b.border, overflow: "hidden" }}>
          <div style={{ width: `${barK * 100}%`, height: "100%", background: stuck ? b.warm : b.accent }} />
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: stuck ? b.warm : b.muted, marginTop: 12, opacity: stuck ? (BK.frac(t * 1.6) < 0.6 ? 1 : 0.35) : 1 }}>
          {Math.round(barK * 100)}% · {stuck ? c.stuckLabel : "…"}
        </div>
      </div>
    </Look>
  ) : null;

  // ---- Scene 2: the turn ---------------------------------------------------------------------
  const s2 = win(B("seam1"), B("seam2")) ? (
    <Look look={BK.merge(S[0].in, S[1].out)} style={FULL}>
      <Beacon t={t} t0={B("turn-a") - 0.3} cx={960} cy={520} color={b.accent} period={2} grow={420} />
      <div style={{ position: "absolute", left: 0, width: 1920, top: 380, textAlign: "center" }}>
        <SplitText text={TC(c.turnA)} t={t} t0={B("turn-a")} kind="rise" step={0.09} style={{ fontFamily: SANS, fontSize: 112, fontWeight: 600, letterSpacing: "-0.035em", color: b.accent }} />
        <div style={{ marginTop: 10 }}>
          <SplitText text={TC(c.turnB)} t={t} t0={B("turn-b")} kind="rise" step={0.07} style={{ fontFamily: SANS, fontSize: 72, fontWeight: 600, letterSpacing: "-0.025em", color: b.text }} />
        </div>
      </div>
    </Look>
  ) : null;

  // ---- Scene 3: the solution (the product in the center, four parts around it) -----------------
  const cx = 960, cy = 560, R = 300, pieces = c.team.slice(0, 4);
  const angles = [-150, -30, 30, 150].map((a) => (a * Math.PI) / 180);
  const focus = BK.easeInOut(BK.seg(t, B("one-line") - 0.2, B("one-line") + 0.6));
  const s3 = win(B("seam2"), B("seam3")) ? (
    <Look look={BK.merge(S[1].in, S[2].out)} style={FULL}>
      <Title t={t} at={B("pieces-title")} text={TC(c.teamTitle)} color={b.text} center top={120} />
      {/* Connector lines first, so every box and label sits on top of them. */}
      <Svg nodes={pieces.map((_, i) => {
        const ex = cx + R * 1.55 * Math.cos(angles[i]), ey = cy + R * 0.82 * Math.sin(angles[i]), d = Math.hypot(ex - cx, ey - cy);
        const sx = cx + ((ex - cx) / d) * 156, sy = cy + ((ey - cy) / d) * 156;
        return BK.route({ pts: BK.linePts([sx, sy], [ex, ey], 16), k: BK.houseOut(BK.seg(t, B(`piece${i + 1}`) - 0.1, B(`piece${i + 1}`) + 0.5)), color: BK.rgba(b.accent, 0.75 - 0.45 * focus), width: 2, glow: 0 });
      })} />
      {pieces.map((name, i) => {
        const x = cx + R * 1.55 * Math.cos(angles[i]), y = cy + R * 0.82 * Math.sin(angles[i]), col = i === 2 ? b.accent2 : b.accent;
        return (
          <Look key={i} look={BK.life(t, { at: B(`piece${i + 1}`), enter: "pop", idle: "float", seed: 70 + i, idleStrength: 0.6 })} style={{ position: "absolute", left: x - 140, top: y - 44 }}>
            <div style={{ width: 280, height: 88, borderRadius: 44, background: b.raised, border: `1.5px solid ${focus > 0 ? mixHex(col, b.border, focus * 0.7) : col}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 600, fontSize: 30, color: focus > 0 ? mixHex(b.text, b.muted, focus) : b.text }}>{TC(name)}</div>
          </Look>
        );
      })}
      <Beacon t={t} t0={B("one-line")} cx={cx} cy={cy} color={b.accent} period={1.4} grow={200} />
      <Look look={BK.life(t, { at: B("hub-in"), enter: "pop", idle: "breathe", seed: 77 })} style={{ position: "absolute", left: cx - 150, top: cy - 150 }}>
        <div style={{ width: 300, height: 300, borderRadius: 150, background: mixHex(b.raised, b.accent, 0.16 + 0.14 * focus), border: `3px solid ${b.accent}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: `0 0 ${40 + 60 * focus}px ${BK.rgba(b.accent, 0.35)}` }}>
          <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 38, color: b.text, textAlign: "center", lineHeight: 1.1 }}>{TC(c.lead)}</div>
          <div style={{ fontFamily: MONO, fontSize: 20, color: b.accent2 }}>{c.channel}</div>
        </div>
      </Look>
      <div style={{ position: "absolute", left: 0, width: 1920, top: 900, textAlign: "center" }}>
        {t < B("one-line") - 0.1 ? (
          <SplitText text={TC(c.teamSub)} t={t} t0={B("hub-sub")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 36, color: b.muted }} />
        ) : (
          <SplitText text={TC(c.oneLine)} t={t} t0={B("one-line")} kind="rise" step={0.08} style={{ fontFamily: SANS, fontSize: 64, fontWeight: 600, letterSpacing: "-0.02em", color: b.accent }} />
        )}
      </div>
    </Look>
  ) : null;

  // ---- Scene 3b: features ----------------------------------------------------------------------
  const icon = (kind: string, col: string) => {
    const st = { fill: "none", stroke: col, strokeWidth: 2.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
    switch (kind) {
      case "video": return <g {...st}><rect x={4} y={8} width={48} height={32} rx={5} /><path d="M23 17 L34 24 L23 31 Z" fill={col} /><path d="M6 49 H20 M25 49 H38 M43 49 H52" /></g>;
      case "email": return <g {...st}><rect x={4} y={10} width={48} height={30} rx={4} /><path d="M5 12 L28 29 L51 12" /><circle cx={14} cy={50} r={3} fill={col} /><circle cx={28} cy={50} r={3} fill={col} /><circle cx={42} cy={50} r={3} fill={col} /><path d="M17 50 H25 M31 50 H39" /></g>;
      case "community": return <g {...st}><circle cx={17} cy={20} r={7} /><circle cx={39} cy={20} r={7} /><circle cx={28} cy={30} r={8} /><path d="M6 46 C8 36 26 36 28 46 M28 46 C30 36 48 36 50 46" /></g>;
      case "rewards": return <g {...st}><circle cx={28} cy={22} r={15} /><path d="M21 22 L26 27 L35 17" /><path d="M20 35 L15 52 L23 48 L28 54 L32 37 M36 35 L41 52 L33 48" /></g>;
      default: return <g {...st}><path d="M28 10 V46 M10 28 H46" /></g>;
    }
  };
  const feats = c.features.slice(0, 5), tileW = 460, tileH = 230, gapX = 40; // five `feat` cues in the sheet: a sixth tile had no cue
  const sF = win(B("seam3"), B("seam4")) ? (
    <Look look={BK.merge(S[2].in, S[3].out)} style={FULL}>
      <Title t={t} at={B("feat-title")} text={TC(c.featuresTitle)} color={b.text} center top={130} size={64} />
      {feats.map((f, i) => {
        const row = i < 3 ? 0 : 1, inRow = row === 0 ? Math.min(3, feats.length) : feats.length - 3, col = row === 0 ? i : i - 3;
        const x0 = (1920 - (inRow * tileW + (inRow - 1) * gapX)) / 2, x = x0 + col * (tileW + gapX), y = 290 + row * (tileH + 40);
        const more = f.icon === "more", c1 = i % 2 ? b.accent2 : b.accent;
        return (
          <Look key={i} look={BK.life(t, { at: B(`feat${i + 1}`), enter: "pop", idle: "card", seed: 90 + i })} style={{ position: "absolute", left: x, top: y }}>
            <div style={{ width: tileW, height: tileH, borderRadius: 18, background: b.raised, border: `1.5px ${more ? "dashed" : "solid"} ${more ? b.border : BK.rgba(c1, 0.7)}`, padding: "30px 34px", boxSizing: "border-box" }}>
              <svg width={56} height={56} viewBox="0 0 56 56">{icon(f.icon, more ? b.muted : c1)}</svg>
              <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 31, lineHeight: 1.2, color: more ? b.muted : b.text, marginTop: 18 }}>{TC(f.label)}</div>
            </div>
          </Look>
        );
      })}
      <div style={{ position: "absolute", left: 0, width: 1920, top: 860, textAlign: "center" }}>
        <SplitText text={TC(c.featuresSub)} t={t} t0={B("feat-sub")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 36, color: b.muted }} />
      </div>
    </Look>
  ) : null;

  // ---- Scene 4: the product in action (a request and a typed reply) ----------------------------
  const replyEnd = BK.typedEnd(c.agentMsg, B("msg-reply") + 0.35, 34);
  const doneK = BK.houseOut(BK.seg(t, B("reply-done"), B("reply-done") + 0.4));
  const s4 = win(B("seam4"), B("seam5")) ? (
    <Look look={BK.merge(S[3].in, S[4].out)} style={FULL}>
      <Title t={t} at={B("chat-title")} text={TC(c.chatTitle)} color={b.text} top={150} size={72} />
      <Look look={BK.life(t, { at: B("channel-in"), enter: "pop", idle: "card", seed: 5 })}>
        <div style={{ ...card, left: 360, top: 310, width: 1200, height: 520 }}>
          <div style={{ height: 70, borderBottom: `1px solid ${b.border}`, display: "flex", alignItems: "center", padding: "0 30px", gap: 10 }}>
            {[0, 1, 2].map((i) => <span key={i} style={{ width: 13, height: 13, borderRadius: 7, background: b.border }} />)}
            <span style={{ fontFamily: MONO, fontSize: 24, color: b.muted, marginLeft: 18 }}>{c.channel}</span>
          </div>
          {[{ at: B("msg-ask"), who: c.ownerName, msg: c.ownerMsg, col: b.warm, typed: false }, { at: B("msg-reply"), who: c.lead, msg: c.agentMsg, col: b.accent, typed: true }].map((m, i) => (
            <Look key={i} look={BK.life(t, { at: m.at, enter: "rise", seed: 7 + i })}>
              <div style={{ display: "flex", gap: 22, padding: "34px 40px 0" }}>
                <div style={{ width: 60, height: 60, borderRadius: 30, background: BK.rgba(m.col, 0.18), border: `1.5px solid ${m.col}`, color: m.col, fontFamily: SANS, fontWeight: 600, fontSize: 26, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{(m.typed && c.agentBadge) || m.who.slice(0, 1)}</div>
                <div>
                  <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 26, color: m.col }}>{m.who}</div>
                  <div style={{ fontFamily: SANS, fontSize: 38, color: b.text, marginTop: 6, width: 1000, lineHeight: 1.25 }}>
                    {m.typed ? <Typed text={m.msg} t={t} t0={m.at + 0.35} cps={34} cursor={t < replyEnd + 0.6} style={{ fontFamily: SANS, fontSize: 38, color: b.text, whiteSpace: "normal" }} /> : m.msg}
                  </div>
                </div>
              </div>
            </Look>
          ))}
          <div style={{ position: "absolute", left: 122, bottom: 44, display: "flex", alignItems: "center", gap: 18, opacity: doneK }}>
            <Svg w={64} h={64} nodes={[BK.checkMark(32, 32, 48, BK.seg(t, B("reply-done"), B("reply-done") + 0.35), b.accent2, 5)]} style={{ position: "relative" }} />
            <span style={{ fontFamily: MONO, fontSize: 32, color: b.accent2 }}>{c.agentDone}</span>
          </div>
        </div>
      </Look>
    </Look>
  ) : null;

  // ---- Scene 5: how it works (the steps) -------------------------------------------------------
  const steps = c.steps.slice(0, 6), n = steps.length, x0 = 150, gap = (1920 - 2 * x0 - 230) / Math.max(1, n - 1), y = 470;
  const pts = steps.map((_, i) => [x0 + 115 + i * gap, y + 48] as [number, number]);
  const path = BK.joinPts(...pts.slice(1).map((p, i) => BK.linePts(pts[i], p, 12)));
  const rk = BK.easeInOut(BK.seg(t, B("route"), B("route") + 2.0));
  const s5 = win(B("seam5"), B("seam6")) ? (
    <Look look={BK.merge(S[4].in, S[5].out)} style={FULL}>
      <Title t={t} at={B("proof-title")} text={TC(c.proofTitle)} color={b.text} top={170} size={56} />
      <Svg nodes={[BK.route({ pts: path, k: rk, color: b.accent, width: 3, glow: 0.5 }), rk > 0 && rk < 1 ? BK.glowDot(BK.pathAt(path, rk).p[0], y + 48, 9, b.accent2, 1) : null]} />
      {steps.map((s, i) => {
        const col = i === 3 ? b.accent2 : i === 4 ? b.warm : b.accent, lit = t >= B("route") && rk >= i / Math.max(1, n - 1) - 0.001;
        return (
          <Look key={i} look={BK.life(t, { at: B("steps") + i * 0.28, enter: "pop", idle: "float", seed: 20 + i, idleStrength: 0.5 })} style={{ position: "absolute", left: x0 + i * gap, top: y }}>
            <div style={{ width: 230, height: 96, borderRadius: 16, background: lit ? mixHex(b.raised, col, 0.16) : b.raised, border: `1.5px solid ${lit ? col : b.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 600, fontSize: 28, color: lit ? b.text : b.muted }}>{TC(s)}</div>
          </Look>
        );
      })}
      <Svg nodes={[BK.pulseRing(pts[n - 1][0], pts[n - 1][1], BK.ringK(t, B("steps-done"), 0.8), { grow: 120, color: b.accent2, width: 2 })]} />
      <div style={{ position: "absolute", left: pts[n - 1][0] - 115, top: 360, width: 230, textAlign: "center", opacity: BK.houseOut(BK.seg(t, B("steps-done"), B("steps-done") + 0.3)) }}>
        <span style={{ fontFamily: MONO, fontSize: 24, color: b.accent2, padding: "6px 16px", border: `1px solid ${b.accent2}`, borderRadius: 999 }}>{c.mergedLabel} ✓</span>
      </div>
      <div style={{ position: "absolute", left: 0, width: 1920, top: 700, textAlign: "center" }}>
        <SplitText text={TC(c.proofNote)} t={t} t0={B("proof-note")} kind="rise" step={0.06} style={{ fontFamily: SANS, fontSize: 48, fontWeight: 600, color: b.text }} />
      </div>
    </Look>
  ) : null;

  // ---- Scene 6: call to action -----------------------------------------------------------------
  const btnK = BK.houseOut(BK.seg(t, B("cta-button"), B("cta-button") + 0.45));
  const s6 = t >= B("seam6") - 0.05 ? (
    <Look look={S[5].in} style={FULL}>
      <Beacon t={t} t0={B("wordmark") - 0.2} cx={960} cy={420} color={b.accent} period={1.8} />
      <div style={{ position: "absolute", left: 0, width: 1920, top: 320, textAlign: "center" }}>
        <SplitText text={TC(b.name)} t={t} t0={B("wordmark")} kind="rise" step={0.09} style={{ fontFamily: SANS, fontSize: 128, fontWeight: 600, letterSpacing: "-0.035em", color: b.text }} />
        <div style={{ marginTop: 18 }}>
          <SplitText text={TC(c.ctaSub)} t={t} t0={B("cta-sub")} kind="rise" step={0.07} style={{ fontFamily: SANS, fontSize: 52, color: b.accent }} />
        </div>
        {c.ctaNote ? <div style={{ marginTop: 22 }}><SplitText text={TC(c.ctaNote)} t={t} t0={B("cta-note")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 32, color: b.muted }} /></div> : null}
        <div style={{ marginTop: 56, opacity: btnK, transform: `scale(${0.85 + 0.15 * btnK})` }}>
          <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 40, color: b.bg, background: b.warm, padding: "22px 58px", borderRadius: 999 }}>{TC(c.ctaButton)}</span>
        </div>
        {c.ctaUrl ? <div style={{ marginTop: 40, fontFamily: MONO, fontSize: 30, color: b.muted, opacity: btnK }}>{c.ctaUrl}</div> : null}
      </div>
    </Look>
  ) : null;

  return (
    <DesignStage camera={BK.camera(t, { dur: SHEET.duration })} background={<BrandBg t={t} b={b} calm={calm} />} bg={b.bg}>
      {s1}{s2}{s3}{sF}{s4}{s5}{s6}
      {S.map((s, i) => <React.Fragment key={i}>{s.bar}</React.Fragment>)}
    </DesignStage>
  );
};
