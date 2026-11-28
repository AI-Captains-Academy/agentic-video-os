// Promo60.tsx — a 58-second promo template: hook → the product in action → how it works → results →
// two options → call to action. Brand and copy come in as props, so the template stays brand-neutral
// and each instance is one JSON file:
//   node tools/broll.mjs remotion Promo60 remotion/src/promo/promo60.beats.json --scale=0.5 \
//     --props=<instance>/promo60.props.json --bed=bed-lydian-60 --name=<instance>-promo60
// Timing lives in promo60.beats.json. Copy changes do not move cues; keep line lengths close to the defaults.
// The default copy is placeholder text ("Your Product", "Step one"): replace every line.

import React from "react";
import { useBrandFonts } from "../load-fonts";
import { BK, DesignStage, Look, SplitText, Svg, Typed, useT } from "../kit/react";
import SHEET from "./promo60.beats.json";
import type { BeatSheet } from "../../../kit/src";
import { titleCase as TC } from "./titleCase";

const B = BK.beats(SHEET as BeatSheet);
export const PROMO60_FPS = SHEET.fps;
export const PROMO60_FRAMES = Math.round(SHEET.duration * SHEET.fps);

export type PromoBrand = {
  name: string; // wordmark text
  bg: string; raised: string; border: string; text: string; muted: string;
  accent: string; // primary accent
  accent2: string; // secondary accent (seams, the fourth step, checks)
  warm: string; // warm accent (the fifth step, the stamp, the call-to-action button)
};
// One group of keys per scene. The key names are a stable contract for instance files; the comments say what each group shows.
export type PromoCopy = {
  // Scene 1, hook: two headline lines (the second in the accent) and a sub line.
  hook: string; hookAccent: string; hookSub: string;
  // Scene 2, the product in action: a window with a request (owner*) and a typed reply (agent*), then a result line.
  agentTitle: string; channel: string; ownerName: string; ownerMsg: string; agentName: string; agentMsg: string; agentDone: string;
  // Scene 3, how it works: up to six steps, a note under them, and the badge on the last step.
  crewTitle: string; steps: string[]; reviewNote: string; mergedLabel: string;
  // Scene 4, results: a panel label, up to four typed lines, and a stamp.
  logTitle: string; logFile: string; logLines: string[]; logStamp: string;
  // Scene 5, two options: two cards, a note under them, and a detail band.
  platformTitle: string; platformA: { title: string; body: string }; platformB: { title: string; body: string }; platformNote: string; backEnd: string;
  // Scene 6, call to action: the brand name, a promise line, a button, and an optional URL.
  ctaSub: string; ctaButton: string; ctaUrl: string;
};
export type PromoProps = { brand: PromoBrand; copy: PromoCopy };

// Neutral defaults: the public template renders with these placeholders. Instances pass their own via --props.
export const PROMO60_DEFAULTS: PromoProps = {
  brand: { name: "Your Studio", bg: "#0B0D12", raised: "#141822", border: "#242B3A", text: "#EDEFF5", muted: "#8B93A7", accent: "#5B9DFF", accent2: "#7CF2C8", warm: "#FFB347" },
  copy: {
    hook: "Your headline,", hookAccent: "in two lines.", hookSub: "Your one-line promise goes here.",
    agentTitle: "See it in action.", channel: "#your-channel", ownerName: "Customer", ownerMsg: "A request your customer would make.",
    agentName: "Your Product", agentMsg: "Your product's answer, in one or two short lines.", agentDone: "Done. Your result here.",
    crewTitle: "How it works.", steps: ["Step one", "Step two", "Step three", "Step four", "Step five", "Step six"],
    reviewNote: "One line on what makes your process different.", mergedLabel: "done",
    logTitle: "Results you can show.", logFile: "results / today.md",
    logLines: ["01  Result one · a number that matters", "02  Result two · a customer outcome", "03  Result three · a milestone", "04  Result four · a short quote"],
    logStamp: "One line your customer will remember.",
    platformTitle: "Two ways to get started.", platformA: { title: "Option one", body: "What this option includes." },
    platformB: { title: "Option two", body: "Who this option is for." }, platformNote: "One line that removes the last doubt.", backEnd: "detail one · detail two · detail three",
    ctaSub: "Your one-line promise.", ctaButton: "Your call to action", ctaUrl: "",
  },
};

const W = 1920;
const SANS = BK.FONT.sans, MONO = BK.FONT.mono;
// Scene wrappers carry the seam clip-path, so they must span the frame (a 0x0 box clips everything).
const FULL: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: 1920, height: 1080 };

// Seams come from the beat sheet ("seam": "<kind>" on each seam cue) and vary (house rule: never twice in a row).
type SeamCue = { id: string; t: number; seam?: string };
function seamFor(t: number, id: string, b: PromoBrand) {
  const cue = (SHEET.cues as SeamCue[]).find((c) => c.id === id)!;
  const kind = (cue.seam ?? "dissolve") as BK.SeamKind;
  const s = BK.seamAt(kind, BK.seg(t, cue.t, cue.t + BK.SEAM_DUR[kind]), { colors: { accent: b.accent, accent2: b.accent2, bg: b.bg, raised: b.raised }, seed: 4 });
  return { out: s.out, in: s.in, bar: s.overlay ? <Svg nodes={[s.overlay]} /> : null };
}

// Background: deep field, slow glow, faint grid, and three slow wave lines along the bottom.
const BrandBg: React.FC<{ t: number; b: PromoBrand }> = ({ t, b }) => {
  const gx = 1300 + 140 * Math.sin(t * 0.21), gy = 380 + 60 * Math.cos(t * 0.17);
  const wave = (y: number, amp: number, len: number, speed: number) => {
    const pts: string[] = [];
    for (let x = -20; x <= 1940; x += 20) pts.push(`${x},${(y + amp * Math.sin((x / len) * Math.PI * 2 + t * speed)).toFixed(1)}`);
    return pts.join(" ");
  };
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <radialGradient id="bgGlow" cx={gx / 1920} cy={gy / 1080} r="0.55"><stop offset="0%" stopColor={b.accent} stopOpacity={0.16} /><stop offset="100%" stopColor={b.bg} stopOpacity={0} /></radialGradient>
        <linearGradient id="bgFade" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={b.bg} stopOpacity={0} /><stop offset="100%" stopColor={b.bg} stopOpacity={0.9} /></linearGradient>
      </defs>
      <rect width={1920} height={1080} fill={b.bg} />
      <rect width={1920} height={1080} fill="url(#bgGlow)" />
      {Array.from({ length: 13 }, (_, i) => <line key={`v${i}`} x1={i * 160} y1={0} x2={i * 160} y2={1080} stroke={b.border} strokeOpacity={0.35} strokeWidth={1} />)}
      {Array.from({ length: 8 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 160} x2={1920} y2={i * 160} stroke={b.border} strokeOpacity={0.35} strokeWidth={1} />)}
      <rect width={1920} height={1080} fill="url(#bgFade)" />
      <polyline points={wave(968, 7, 520, 0.55)} fill="none" stroke={b.accent} strokeOpacity={0.28} strokeWidth={1.5} />
      <polyline points={wave(998, 9, 680, -0.42)} fill="none" stroke={b.accent2} strokeOpacity={0.18} strokeWidth={1.5} />
      <polyline points={wave(1030, 11, 860, 0.33)} fill="none" stroke={b.accent} strokeOpacity={0.12} strokeWidth={1.5} />
    </svg>
  );
};

// Beacon: concentric rings from one point. Opens the promo and closes it (the end rhymes with the start).
const Beacon: React.FC<{ t: number; t0: number; cx: number; cy: number; color: string; period?: number; dot?: boolean }> = ({ t, t0, cx, cy, color, period = 1.6, dot = true }) => {
  if (t < t0) return null;
  const rings = [0, 1, 2].map((i) => {
    const k = BK.frac((t - t0) / period + i / 3);
    return BK.pulseRing(cx, cy, k, { r0: 14, grow: 260, color, width: 2, alpha: 0.55 });
  });
  const on = BK.houseOut(BK.seg(t, t0, t0 + 0.4));
  return <Svg nodes={[...rings, dot ? BK.glowDot(cx, cy, 10 * on, color, on) : null]} />;
};

const Title: React.FC<{ t: number; at: number; text: string; b: PromoBrand; top?: number }> = ({ t, at, text, b, top = 150 }) => (
  <div style={{ position: "absolute", left: 160, top }}>
    <SplitText text={TC(text)} t={t} t0={at} kind="rise" step={0.06} style={{ fontFamily: SANS, fontSize: 64, fontWeight: 600, letterSpacing: "-0.02em", color: b.text }} />
  </div>
);

export const Promo60: React.FC<Partial<PromoProps>> = (props) => {
  useBrandFonts();
  const t = useT();
  const b = { ...PROMO60_DEFAULTS.brand, ...(props.brand ?? {}) };
  const c = { ...PROMO60_DEFAULTS.copy, ...(props.copy ?? {}) };
  const S = ["seam1", "seam2", "seam3", "seam4", "seam5"].map((id) => seamFor(t, id, b));
  const win = (a: number, z: number) => t >= a - 0.05 && t <= z + 1.1;
  const card: React.CSSProperties = { position: "absolute", background: b.raised, border: `1px solid ${b.border}`, borderRadius: 18, boxShadow: `0 24px 60px ${BK.rgba("#000000", 0.35)}` };

  // ---- Scene 1: hook -------------------------------------------------------------------------
  const s1 = win(0, B("seam1")) ? (
    <Look look={S[0].out} style={FULL}>
      <div style={{ position: "absolute", left: 160, top: 196 }}>
        <Look look={BK.life(t, { at: B("brand-in"), enter: "rise", idle: "float", seed: 3 })}>
          <span style={{ fontFamily: MONO, fontSize: 24, color: b.accent, padding: "8px 18px", border: `1px solid ${BK.rgba(b.accent, 0.5)}`, borderRadius: 999 }}>{TC(b.name)}</span>
        </Look>
      </div>
      <div style={{ position: "absolute", left: 160, top: 330, width: 1100 }}>
        <SplitText text={TC(c.hook)} t={t} t0={B("hook-in")} kind="rise" step={0.08} style={{ fontFamily: SANS, fontSize: 104, fontWeight: 600, letterSpacing: "-0.03em", color: b.text, lineHeight: 1.05 }} />
        <div>
          <SplitText text={TC(c.hookAccent)} t={t} t0={B("hook-accent")} kind="rise" step={0.08} style={{ fontFamily: SANS, fontSize: 104, fontWeight: 600, letterSpacing: "-0.03em", color: b.accent, lineHeight: 1.1 }} />
        </div>
        <div style={{ marginTop: 40 }}>
          <SplitText text={TC(c.hookSub)} t={t} t0={B("hook-sub")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 36, color: b.muted }} />
        </div>
      </div>
      <Beacon t={t} t0={B("beacon")} cx={1520} cy={500} color={b.accent} />
    </Look>
  ) : null;

  // ---- Scene 2: the product in action (a request and a typed reply) ---------------------------
  const replyEnd = BK.typedEnd(c.agentMsg, B("msg-reply") + 0.35, 34);
  const doneK = BK.houseOut(BK.seg(t, B("reply-done"), B("reply-done") + 0.4));
  const s2 = win(B("seam1"), B("seam2")) ? (
    <Look look={BK.merge(S[0].in, S[1].out)} style={FULL}>
      <Title t={t} at={B("demo-title")} text={c.agentTitle} b={b} />
      <Look look={BK.life(t, { at: B("channel-in"), enter: "pop", idle: "card", seed: 5 })}>
        <div style={{ ...card, left: 460, top: 300, width: 1000, height: 470 }}>
          <div style={{ height: 64, borderBottom: `1px solid ${b.border}`, display: "flex", alignItems: "center", padding: "0 26px", gap: 10 }}>
            {[0, 1, 2].map((i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 6, background: b.border }} />)}
            <span style={{ fontFamily: MONO, fontSize: 22, color: b.muted, marginLeft: 18 }}>{c.channel}</span>
          </div>
          {[{ at: B("msg-ask"), who: c.ownerName, msg: c.ownerMsg, col: b.warm, typed: false }, { at: B("msg-reply"), who: c.agentName, msg: c.agentMsg, col: b.accent, typed: true }].map((m, i) => (
            <Look key={i} look={BK.life(t, { at: m.at, enter: "rise", seed: 7 + i })}>
              <div style={{ display: "flex", gap: 20, padding: "30px 34px 0" }}>
                <div style={{ width: 54, height: 54, borderRadius: 27, background: BK.rgba(m.col, 0.18), border: `1.5px solid ${m.col}`, color: m.col, fontFamily: SANS, fontWeight: 600, fontSize: 24, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{m.who.slice(0, 1)}</div>
                <div>
                  <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 24, color: m.col }}>{m.who}</div>
                  <div style={{ fontFamily: SANS, fontSize: 32, color: b.text, marginTop: 6, width: 820 }}>
                    {m.typed ? <Typed text={m.msg} t={t} t0={m.at + 0.35} cps={34} cursor={t < replyEnd + 0.6} style={{ fontFamily: SANS, fontSize: 32, color: b.text, whiteSpace: "normal" }} /> : m.msg}
                  </div>
                </div>
              </div>
            </Look>
          ))}
          <div style={{ position: "absolute", left: 108, bottom: 46, display: "flex", alignItems: "center", gap: 18, opacity: doneK }}>
            <Svg w={60} h={60} nodes={[BK.checkMark(30, 30, 44, BK.seg(t, B("reply-done"), B("reply-done") + 0.35), b.accent2, 5)]} style={{ position: "relative" }} />
            <span style={{ fontFamily: MONO, fontSize: 28, color: b.accent2 }}>{c.agentDone}</span>
          </div>
        </div>
      </Look>
    </Look>
  ) : null;

  // ---- Scene 3: how it works (the steps) -------------------------------------------------------
  const steps = c.steps.slice(0, 6), n = steps.length, x0 = 150, gap = (1920 - 2 * x0 - 230) / Math.max(1, n - 1), y = 520;
  const pts = steps.map((_, i) => [x0 + 115 + i * gap, y + 48] as [number, number]);
  const rk = BK.easeInOut(BK.seg(t, B("route"), B("route") + 2.4));
  const s3 = win(B("seam2"), B("seam3")) ? (
    <Look look={BK.merge(S[1].in, S[2].out)} style={FULL}>
      <Title t={t} at={B("steps-title")} text={c.crewTitle} b={b} />
      <Svg nodes={[
        BK.route({ pts: BK.joinPts(...pts.slice(1).map((p, i) => BK.linePts(pts[i], p, 12))), k: rk, color: b.accent, width: 3, glow: 0.5 }),
        rk > 0 && rk < 1 ? BK.glowDot(BK.pathAt(BK.joinPts(...pts.slice(1).map((p, i) => BK.linePts(pts[i], p, 12))), rk).p[0], y + 48, 9, b.accent2, 1) : null,
      ]} />
      {steps.map((s, i) => {
        const at = B(`step${i + 1}`), col = i === 3 ? b.accent2 : i === 4 ? b.warm : b.accent;
        const lit = rk >= i / Math.max(1, n - 1) - 0.001 && t >= B("route");
        return (
          <Look key={i} look={BK.life(t, { at, enter: "pop", idle: "float", seed: 20 + i, idleStrength: 0.5 })} style={{ position: "absolute", left: x0 + i * gap, top: y }}>
            <div style={{ width: 230, height: 96, borderRadius: 16, background: lit ? BK.rgba(col, 0.14) : b.raised, border: `1.5px solid ${lit ? col : b.border}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 600, fontSize: 28, color: lit ? b.text : b.muted }}>{TC(s)}</div>
            <div style={{ fontFamily: MONO, fontSize: 18, color: b.muted, textAlign: "center", marginTop: 12 }}>{String(i + 1).padStart(2, "0")}</div>
          </Look>
        );
      })}
      <div style={{ position: "absolute", left: 0, width: 1920, top: 720, textAlign: "center" }}>
        <SplitText text={TC(c.reviewNote)} t={t} t0={B("steps-note")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 38, color: b.text }} />
      </div>
      <Svg nodes={[
        BK.pulseRing(pts[n - 1][0], pts[n - 1][1], BK.ringK(t, B("steps-done"), 0.8), { grow: 120, color: b.accent2, width: 2 }),
      ]} />
      <div style={{ position: "absolute", left: pts[n - 1][0] - 115, top: 400, width: 230, textAlign: "center", opacity: BK.houseOut(BK.seg(t, B("steps-done"), B("steps-done") + 0.3)) }}>
        <span style={{ fontFamily: MONO, fontSize: 24, color: b.accent2, padding: "6px 16px", border: `1px solid ${b.accent2}`, borderRadius: 999 }}>{c.mergedLabel} ✓</span>
      </div>
    </Look>
  ) : null;

  // ---- Scene 4: results (typed lines and a stamp) ----------------------------------------------
  const stamp = BK.stampLook(t, B("proof-stamp"));
  const s4 = win(B("seam3"), B("seam4")) ? (
    <Look look={BK.merge(S[2].in, S[3].out)} style={FULL}>
      <Title t={t} at={B("proof-title")} text={c.logTitle} b={b} />
      <Look look={BK.life(t, { at: B("proof-panel"), enter: "rise", idle: "card", seed: 31 })}>
        <div style={{ ...card, left: 260, top: 290, width: 1400, height: 420, padding: "34px 44px" }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: b.muted, marginBottom: 22 }}>{c.logFile}</div>
          {c.logLines.slice(0, 4).map((line, i) => (
            <div key={i} style={{ height: 70 }}>
              {t >= B(`proof${i + 1}`) - 0.2 ? <Typed text={`## ${line}`} t={t} t0={B(`proof${i + 1}`)} cps={40} cursor={t < B(`proof${i + 1}`) + 1.6} style={{ fontSize: 30, color: i % 2 ? b.text : b.accent }} /> : null}
            </div>
          ))}
        </div>
      </Look>
      {t >= B("proof-stamp") - 0.2 ? (
        <div style={{ position: "absolute", left: 960, top: 820, transform: `translate(-50%, -50%) rotate(-3deg) scale(${stamp.scale})`, opacity: stamp.opacity }}>
          <span style={{ fontFamily: MONO, fontSize: 34, color: b.warm, padding: "12px 26px", border: `2.5px solid ${b.warm}`, borderRadius: 10, whiteSpace: "nowrap", background: BK.rgba(b.warm, 0.08) }}>{TC(c.logStamp)}</span>
        </div>
      ) : null}
    </Look>
  ) : null;

  // ---- Scene 5: two options (two cards, a note, a detail band) ---------------------------------
  const optionCard = (p: { title: string; body: string }, x: number, at: number, col: string, seed: number) => (
    <Look look={BK.life(t, { at, enter: "pop", idle: "card", seed })} style={{ position: "absolute", left: x, top: 300 }}>
      <div style={{ ...card, position: "relative", width: 640, height: 250, padding: "38px 44px", borderColor: BK.rgba(col, 0.6) }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 52, color: col }}>{TC(p.title)}</div>
        <div style={{ fontFamily: SANS, fontSize: 32, color: b.text, marginTop: 18 }}>{p.body}</div>
      </div>
    </Look>
  );
  const bandK = BK.houseOut(BK.seg(t, B("options-band"), B("options-band") + 0.6));
  const s5 = win(B("seam4"), B("seam5")) ? (
    <Look look={BK.merge(S[3].in, S[4].out)} style={FULL}>
      <Title t={t} at={B("options-title")} text={c.platformTitle} b={b} />
      {optionCard(c.platformA, 260, B("option-a"), b.accent, 41)}
      <div style={{ position: "absolute", left: 960, top: 425, transform: "translate(-50%, -50%)", opacity: BK.seg(t, B("option-b") - 0.3, B("option-b")), fontFamily: MONO, fontSize: 26, color: b.muted }}>or</div>
      {optionCard(c.platformB, 1020, B("option-b"), b.accent2, 42)}
      <div style={{ position: "absolute", left: 0, width: 1920, top: 640, textAlign: "center" }}>
        <SplitText text={TC(c.platformNote)} t={t} t0={B("options-note")} kind="rise" step={0.05} style={{ fontFamily: SANS, fontSize: 40, fontWeight: 600, color: b.text }} />
      </div>
      <div style={{ position: "absolute", left: 260, top: 780, width: 1400, height: 70, borderRadius: 12, border: `1px dashed ${b.border}`, background: BK.rgba(b.raised, 0.6), opacity: bandK, transform: `translateY(${(1 - bandK) * 30}px)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontFamily: MONO, fontSize: 24, color: b.muted }}>{c.backEnd}</span>
      </div>
    </Look>
  ) : null;

  // ---- Scene 6: call to action (rhymes with the opening beacon) --------------------------------
  const btnK = BK.houseOut(BK.seg(t, B("cta-button"), B("cta-button") + 0.45));
  const s6 = t >= B("seam5") - 0.05 ? (
    <Look look={S[4].in} style={FULL}>
      <Beacon t={t} t0={B("wordmark") - 0.2} cx={960} cy={430} color={b.accent} period={1.8} dot={false} />
      <div style={{ position: "absolute", left: 0, width: 1920, top: 330, textAlign: "center" }}>
        <SplitText text={TC(b.name)} t={t} t0={B("wordmark")} kind="rise" step={0.09} style={{ fontFamily: SANS, fontSize: 128, fontWeight: 600, letterSpacing: "-0.035em", color: b.text }} />
        <div style={{ marginTop: 18 }}>
          <SplitText text={TC(c.ctaSub)} t={t} t0={B("cta-sub")} kind="rise" step={0.07} style={{ fontFamily: SANS, fontSize: 48, color: b.accent }} />
        </div>
        <div style={{ marginTop: 64, opacity: btnK, transform: `scale(${0.85 + 0.15 * btnK})` }}>
          <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 38, color: b.bg, background: b.warm, padding: "20px 54px", borderRadius: 999 }}>{TC(c.ctaButton)}</span>
        </div>
        {c.ctaUrl ? <div style={{ marginTop: 40, fontFamily: MONO, fontSize: 30, color: b.muted, opacity: btnK }}>{c.ctaUrl}</div> : null}
      </div>
    </Look>
  ) : null;

  return (
    <DesignStage camera={BK.camera(t, { dur: SHEET.duration })} background={<BrandBg t={t} b={b} />} bg={b.bg}>
      {s1}{s2}{s3}{s4}{s5}{s6}
      {S.map((s, i) => <React.Fragment key={i}>{s.bar}</React.Fragment>)}
    </DesignStage>
  );
};
