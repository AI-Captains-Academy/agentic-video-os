// motion.ts — the house motion language as pure functions of time.
//
// Every visual element has a LIFE: it enters, it idles while on screen, it exits.
//   const look = life(t, { at: 0.4, until: 4.2, enter: "rise", idle: "float", exit: "fade", seed: 3 });
//   Remotion:     <div style={css(look)} />
//   HyperFrames:  apply(el, look)
//
// Law 1 — nothing that is on screen is ever fully still. Idle motion is SUBTLE: 2–6 px drift,
//         ≤1.5% scale breathing, slow (0.1–0.4 Hz). The viewer should feel it, not see it.
// Law 2 — entrances are fast out, long settle (houseOut). 0.45–0.8 s. Never linear.
// Law 3 — stagger related items 60–120 ms apart. Unrelated items get their own beat.
// Law 4 — every entrance that matters has a sound cue at the same time (see cues.ts).

import {
  Ease, backOutS, clamp, ease, easeIn, easeInOut, expoOut, fbm, hash, houseInOut, houseOut, lerp, noise1,
  quartOut, r2, seedOf, seg, settle, TAU,
} from "./core";

/** A framework-free description of how an element looks at one instant. */
export type Look = {
  opacity?: number;
  x?: number; // px (design grid)
  y?: number;
  scale?: number;
  sx?: number;
  sy?: number;
  rot?: number; // degrees
  skewX?: number; // degrees
  blur?: number; // px
  bright?: number; // 1 = normal; >1 brighter (use sparingly; drives emphasis flashes)
  clip?: string; // CSS clip-path
};

export const NEUTRAL: Required<Omit<Look, "clip">> = { opacity: 1, x: 0, y: 0, scale: 1, sx: 1, sy: 1, rot: 0, skewX: 0, blur: 0, bright: 1 };

/** Combine looks: opacity × , positions + , scales × , rot + , blur + , clip = last one set. */
export function merge(...looks: (Look | undefined | null | false)[]): Look {
  const o: Look = { ...NEUTRAL };
  for (const l of looks) {
    if (!l) continue;
    if (l.opacity != null) o.opacity = o.opacity! * l.opacity;
    if (l.x != null) o.x = o.x! + l.x;
    if (l.y != null) o.y = o.y! + l.y;
    if (l.scale != null) o.scale = o.scale! * l.scale;
    if (l.sx != null) o.sx = o.sx! * l.sx;
    if (l.sy != null) o.sy = o.sy! * l.sy;
    if (l.rot != null) o.rot = o.rot! + l.rot;
    if (l.skewX != null) o.skewX = o.skewX! + l.skewX;
    if (l.blur != null) o.blur = o.blur! + l.blur;
    if (l.bright != null) o.bright = o.bright! * l.bright;
    if (l.clip) o.clip = l.clip;
  }
  return o;
}

/** Look → CSS properties. Works as a React style object and with Object.assign(el.style, …). */
export function css(l: Look): { opacity: number; transform: string; filter: string; clipPath: string; willChange: string } {
  const m = merge(l);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const sx = r3(m.scale! * m.sx!), sy = r3(m.scale! * m.sy!);
  const parts: string[] = [];
  if (m.x || m.y) parts.push(`translate(${r2(m.x!)}px, ${r2(m.y!)}px)`);
  if (m.rot) parts.push(`rotate(${r2(m.rot!)}deg)`);
  if (m.skewX) parts.push(`skewX(${r2(m.skewX!)}deg)`);
  if (sx !== 1 || sy !== 1) parts.push(`scale(${sx}, ${sy})`);
  const f: string[] = [];
  if (m.blur! > 0.05) f.push(`blur(${r2(m.blur!)}px)`);
  if (Math.abs(m.bright! - 1) > 0.005) f.push(`brightness(${r2(m.bright!)})`);
  return {
    opacity: r3(clamp(m.opacity!)),
    transform: parts.join(" ") || "none",
    filter: f.join(" ") || "none",
    clipPath: m.clip || "none",
    willChange: "transform, opacity",
  };
}

/** Apply a look to a DOM element (HyperFrames / plain HTML). */
export function apply(el: Element | null | undefined, l: Look): void {
  if (!el) return;
  const s = (el as HTMLElement).style, c = css(l);
  s.opacity = String(c.opacity);
  s.transform = c.transform;
  s.filter = c.filter;
  s.clipPath = c.clipPath;
}

// ---------- entrances ---------------------------------------------------------------
export type EnterKind =
  | "fade" | "rise" | "drop" | "pop" | "snap" | "blur" | "slide-left" | "slide-right"
  | "mask-up" | "mask-down" | "wipe-right" | "wipe-left" | "scale-x" | "scale-y" | "iris" | "unfold" | "none";

export type EnterOpts = { dur?: number; dist?: number; ease?: Ease };

/** Progress-based entrance look. p = 0 (hidden) → 1 (resting). */
export function enterAt(kind: EnterKind, p: number, o: EnterOpts = {}): Look {
  const d = o.dist ?? 28;
  const e = o.ease ?? houseOut;
  const k = e(p), fadeK = easeOut2(p);
  switch (kind) {
    case "none": return {};
    case "fade": return { opacity: fadeK };
    case "rise": return { opacity: fadeK, y: (1 - k) * d, blur: (1 - k) * 6 };
    case "drop": return { opacity: fadeK, y: -(1 - backOutS(1.3)(p)) * d * 1.4 };
    case "pop": { const b = backOutS(1.6)(p); return { opacity: clamp(p * 3), scale: lerp(0.55, 1, b) }; }
    case "snap": { const b = expoOut(p); return { opacity: clamp(p * 4), scale: lerp(1.18, 1, b), blur: (1 - b) * 4, bright: lerp(1.6, 1, b) }; }
    case "blur": return { opacity: fadeK, scale: lerp(1.06, 1, k), blur: (1 - k) * 22 };
    case "slide-left": return { opacity: fadeK, x: (1 - k) * d * 2 };
    case "slide-right": return { opacity: fadeK, x: -(1 - k) * d * 2 };
    case "mask-up": return { clip: `inset(${r2((1 - k) * 100)}% 0 0 0)`, y: (1 - k) * d * 0.5 };
    case "mask-down": return { clip: `inset(0 0 ${r2((1 - k) * 100)}% 0)`, y: -(1 - k) * d * 0.5 };
    case "wipe-right": return { clip: `inset(0 ${r2((1 - k) * 100)}% 0 0)` };
    case "wipe-left": return { clip: `inset(0 0 0 ${r2((1 - k) * 100)}%)` };
    case "scale-x": return { sx: Math.max(0.0001, k), opacity: clamp(p * 6) };
    case "scale-y": return { sy: Math.max(0.0001, k), opacity: clamp(p * 6) };
    case "iris": return { clip: `circle(${r2(k * 75)}% at 50% 50%)` };
    case "unfold": { const a = houseOut(seg(p, 0, 0.55)), b = houseOut(seg(p, 0.4, 1)); return { sx: Math.max(0.0001, a), sy: lerp(0.04, 1, b), opacity: clamp(p * 5) }; }
  }
}
const easeOut2 = (p: number) => 1 - Math.pow(1 - clamp(p), 2);

/** Default durations per entrance (seconds). Tuned for 30 fps b-roll read at full speed. */
export const ENTER_DUR: Record<EnterKind, number> = {
  none: 0, fade: 0.5, rise: 0.7, drop: 0.65, pop: 0.55, snap: 0.4, blur: 0.8, "slide-left": 0.7, "slide-right": 0.7,
  "mask-up": 0.75, "mask-down": 0.75, "wipe-right": 0.8, "wipe-left": 0.8, "scale-x": 0.7, "scale-y": 0.7, iris: 0.9, unfold: 0.8,
};

/** Time-based entrance: starts at t0. */
export const enter = (kind: EnterKind, t: number, t0: number, o: EnterOpts = {}): Look =>
  enterAt(kind, seg(t, t0, t0 + (o.dur ?? ENTER_DUR[kind])), o);

// ---------- exits -------------------------------------------------------------------
export type ExitKind = "fade" | "sink" | "lift" | "shrink" | "blur" | "wipe-right" | "wipe-left" | "mask-down" | "none";
export const EXIT_DUR: Record<ExitKind, number> = { none: 0, fade: 0.4, sink: 0.45, lift: 0.45, shrink: 0.35, blur: 0.5, "wipe-right": 0.5, "wipe-left": 0.5, "mask-down": 0.5 };

/** Exit look. q = 0 (resting) → 1 (gone). Exits are faster and use ease-IN (they leave with purpose). */
export function exitAt(kind: ExitKind, q: number, dist = 24): Look {
  const k = easeIn(q), f = 1 - ease(q);
  switch (kind) {
    case "none": return {};
    case "fade": return { opacity: f };
    case "sink": return { opacity: f, y: k * dist };
    case "lift": return { opacity: f, y: -k * dist };
    case "shrink": return { opacity: f, scale: lerp(1, 0.85, k) };
    case "blur": return { opacity: f, blur: k * 16, scale: lerp(1, 1.04, k) };
    case "wipe-right": return { clip: `inset(0 0 0 ${r2(houseInOut(q) * 100)}%)` };
    case "wipe-left": return { clip: `inset(0 ${r2(houseInOut(q) * 100)}% 0 0)` };
    case "mask-down": return { clip: `inset(${r2(houseInOut(q) * 100)}% 0 0 0)`, y: k * dist * 0.5 };
  }
}
export const exit = (kind: ExitKind, t: number, t1: number, dur?: number): Look =>
  exitAt(kind, seg(t, t1, t1 + (dur ?? EXIT_DUR[kind])));

// ---------- idles: subtle life while static ----------------------------------------
export type IdleKind = "float" | "breathe" | "drift" | "sway" | "hover" | "still" | "card";

/** Idle look. strength 1 = house default (subtle). seed keeps neighbours out of sync (no twinning). */
export function idle(kind: IdleKind, t: number, seed: number | string = 0, strength = 1): Look {
  const s = seedOf(seed), k = strength;
  switch (kind) {
    case "still": return {};
    case "float": return { x: fbm(t, s, 0.18) * 2.5 * k, y: fbm(t, s + 3.3, 0.22) * 4 * k };
    case "breathe": return { scale: 1 + Math.sin((t * 0.28 + hash(s)) * TAU) * 0.008 * k };
    case "drift": return { x: fbm(t, s, 0.09) * 6 * k, y: fbm(t, s + 1.7, 0.11) * 4 * k };
    case "sway": return { rot: fbm(t, s, 0.15) * 0.6 * k, y: fbm(t, s + 2.1, 0.2) * 2 * k };
    case "hover": return { y: Math.sin((t * 0.45 + hash(s)) * TAU) * 5 * k, rot: Math.sin((t * 0.45 + hash(s) + 0.25) * TAU) * 0.35 * k };
    case "card": // the default for panels/cards: float + breathe, very gentle
      return merge(idle("float", t, s, 0.8 * k), idle("breathe", t, s + 5, 0.7 * k));
  }
}

/** Idle that fades IN after the entrance settles, so the entrance curve stays clean. */
const idleRamp = (t: number, from: number) => ease(seg(t, from, from + 0.8));

// ---------- life: enter → idle → exit in one call ----------------------------------
export type LifeOpts = {
  at: number; // entrance start (s)
  until?: number; // exit start (s). Omit = stays to the end.
  enter?: EnterKind;
  enterDur?: number;
  dist?: number;
  exit?: ExitKind;
  exitDur?: number;
  idle?: IdleKind;
  idleStrength?: number;
  seed?: number | string;
  ease?: Ease;
};
export function life(t: number, o: LifeOpts): Look {
  const ek = o.enter ?? "rise", dur = o.enterDur ?? ENTER_DUR[ek];
  // Before the entrance: the p = 0 pose (hidden by opacity 0 or a closed clip; "none" stays visible).
  if (t < o.at) return enterAt(ek, 0, { dist: o.dist, ease: o.ease });
  const L: (Look | null)[] = [enterAt(ek, seg(t, o.at, o.at + dur), { dist: o.dist, ease: o.ease })];
  if (o.idle && o.idle !== "still") {
    const r = idleRamp(t, o.at + dur * 0.6);
    const I = idle(o.idle, t, o.seed ?? o.at, (o.idleStrength ?? 1) * r);
    L.push(I);
  }
  if (o.until != null && t >= o.until) L.push(exitAt(o.exit ?? "fade", seg(t, o.until, o.until + (o.exitDur ?? EXIT_DUR[o.exit ?? "fade"]))));
  return merge(...L);
}
/** Is the element visible at all at t? Use to skip rendering. */
export const alive = (t: number, o: LifeOpts): boolean =>
  t >= o.at && (o.until == null || t < o.until + (o.exitDur ?? EXIT_DUR[o.exit ?? "fade"]));

// ---------- stagger -----------------------------------------------------------------
/** Start time of item i in a stagger. `from` = "start" | "center" | "end" | "random". */
export function staggerAt(i: number, n: number, t0: number, step = 0.08, from: "start" | "center" | "end" | "random" = "start", seed = 0): number {
  let k = i;
  if (from === "end") k = n - 1 - i;
  else if (from === "center") k = Math.abs(i - (n - 1) / 2);
  else if (from === "random") k = hash(seed * 31 + i) * (n - 1);
  return t0 + k * step;
}

/** Split text into words (or chars) and give each its own look. Renders as inline-block spans. */
export function splitLooks(text: string, t: number, t0: number, o: { by?: "word" | "char"; step?: number; kind?: EnterKind; dur?: number; dist?: number } = {}): { s: string; look: Look }[] {
  const by = o.by ?? "word";
  const parts = by === "word" ? text.split(/(\s+)/) : Array.from(text);
  let idx = 0;
  return parts.map((s) => {
    if (/^\s+$/.test(s)) return { s, look: {} };
    const at = t0 + idx++ * (o.step ?? (by === "word" ? 0.07 : 0.025));
    return { s, look: enter(o.kind ?? "rise", t, at, { dur: o.dur ?? 0.6, dist: o.dist ?? 18 }) };
  });
}

/** Typewriter: how many characters are visible, and whether the block cursor shows. cps = chars/sec. */
export function typed(text: string, t: number, t0: number, cps = 32, o: { jitter?: number; seed?: number } = {}): { shown: string; n: number; done: boolean; cursorOn: boolean } {
  // Human typing: per-char delay varies ±jitter (deterministic), punctuation pauses.
  const j = o.jitter ?? 0.45, seed = o.seed ?? 7;
  let acc = t0, n = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    let d = (1 / cps) * (1 + (hash(seed + i * 1.37) - 0.5) * 2 * j);
    if (/[.,!?;:]/.test(ch)) d += 0.12;
    if (acc + d > t) break;
    acc += d; n++;
  }
  const done = n >= text.length;
  // Cursor: solid while typing; blinks at 1.06 s (macOS caret rate) when idle.
  const ph = (((t - (done ? acc : t0)) % 1.06) + 1.06) % 1.06;
  const cursorOn = !done && t >= t0 ? true : ph < 0.53;
  return { shown: text.slice(0, n), n, done, cursorOn };
}

/** Time at which typed() finishes (for chaining cues). */
export function typedEnd(text: string, t0: number, cps = 32, o: { jitter?: number; seed?: number } = {}): number {
  const j = o.jitter ?? 0.45, seed = o.seed ?? 7;
  let acc = t0;
  for (let i = 0; i < text.length; i++) {
    let d = (1 / cps) * (1 + (hash(seed + i * 1.37) - 0.5) * 2 * j);
    if (/[.,!?;:]/.test(text[i])) d += 0.12;
    acc += d;
  }
  return acc;
}

/** The time each character of typed() appears — feed these to the beat sheet as "key" cues. */
export function typedKeyTimes(text: string, t0: number, cps = 32, o: { jitter?: number; seed?: number; skipSpaces?: boolean } = {}): number[] {
  const j = o.jitter ?? 0.45, seed = o.seed ?? 7, out: number[] = [];
  let acc = t0;
  for (let i = 0; i < text.length; i++) {
    let d = (1 / cps) * (1 + (hash(seed + i * 1.37) - 0.5) * 2 * j);
    if (/[.,!?;:]/.test(text[i])) d += 0.12;
    acc += d;
    if (!(o.skipSpaces && text[i] === " ")) out.push(acc);
  }
  return out;
}

/** Decode effect for MONO labels only: characters resolve left→right from glyph noise. Use sparingly. */
export function decode(text: string, t: number, t0: number, dur = 0.6, seed = 1): string {
  const GL = "▯▮░▒01<>/\\_-=+";
  const p = seg(t, t0, t0 + dur);
  if (p >= 1) return text;
  if (p <= 0) return "";
  const frame = Math.floor(t * 24);
  return Array.from(text).map((c, i) => {
    const ci = i / Math.max(1, text.length - 1);
    if (c === " ") return " ";
    if (p > ci * 0.8 + 0.2) return c;
    if (p < ci * 0.8) return "";
    return GL[Math.floor(hash(seed + i * 7 + frame * 13) * GL.length)];
  }).join("");
}

/** Number counter with house ease. Returns the current value (round it yourself). */
export const countTo = (t: number, t0: number, dur: number, from: number, to: number, e: Ease = quartOut): number =>
  lerp(from, to, e(seg(t, t0, t0 + dur)));

/** SVG line draw: returns 0..1 drawn fraction → use strokeDasharray=L, strokeDashoffset=L*(1-k). */
export const draw = (t: number, t0: number, dur = 0.8, e: Ease = easeInOut): number => e(seg(t, t0, t0 + dur));

// ---------- camera -----------------------------------------------------------------
/**
 * Slow camera life for a whole scene: a gentle push-in plus organic drift.
 * Keep push ≤ 4% (render-review: zoom eats edge margins). Returns a Look to apply to the scene root
 * with transform-origin at the focus point.
 */
export function camera(t: number, o: { dur: number; push?: number; drift?: number; seed?: number; startAt?: number } ): Look {
  const push = o.push ?? 0.03, dr = o.drift ?? 1, s = o.seed ?? 11;
  const k = easeInOut(seg(t, o.startAt ?? 0, o.dur));
  return { scale: 1 + push * k, x: noise1(t, s, 0.07) * 5 * dr, y: noise1(t, s + 4, 0.08) * 3.5 * dr, rot: noise1(t, s + 8, 0.05) * 0.12 * dr };
}

/** Punch-in accent: a quick 1.5% scale bump that settles (on a beat or a reveal). */
export const punch = (t: number, t0: number, amt = 0.015): Look => ({ scale: 1 + (t >= t0 ? amt * Math.exp(-7 * (t - t0)) : 0) });

/** Accent flash on emphasis (brightness 1 → 1.35 → 1). */
export const flash = (t: number, t0: number, amt = 0.35, dur = 0.35): Look => ({ bright: 1 + amt * (t >= t0 && t < t0 + dur ? Math.exp(-((t - t0) / dur) * 4) : 0) });
