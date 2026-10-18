// core.ts — math, easing, and time helpers. Every function is a PURE function of time.
//
// Both renderers (Remotion and HyperFrames) seek frames out of order and in parallel.
// So nothing here keeps state between frames: no counters, no Math.random, no clocks.
// Time is always in SECONDS. Remotion callers pass frame / fps.
//
// Ported in spirit from JohnHeibel/ClaudeAnimationBase (MIT) core.js: spring, ring,
// take, jump, arcPt, onTwos, kf, hash, pulse. Tuned for a geometric, dark-mode look.

export const TAU = Math.PI * 2;

export const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const invLerp = (a: number, b: number, x: number): number => (b === a ? 0 : (x - a) / (b - a));
export const frac = (x: number): number => x - Math.floor(x);

/** 0..1 progress of t through [a, b], clamped. */
export const seg = (t: number, a: number, b: number): number => clamp(invLerp(a, b, t));

// ---------- easing (input clamped to 0..1) -------------------------------------------
export type Ease = (x: number) => number;
export const linear: Ease = (x) => clamp(x);
export const ease: Ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };               // smoothstep
export const easeIn: Ease = (x) => Math.pow(clamp(x), 3);
export const easeOut: Ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
export const easeInOut: Ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const expoOut: Ease = (x) => { x = clamp(x); return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); };
export const expoInOut: Ease = (x) => {
  x = clamp(x);
  if (x === 0 || x === 1) return x;
  return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
};
export const quartOut: Ease = (x) => 1 - Math.pow(1 - clamp(x), 4);
export const quintOut: Ease = (x) => 1 - Math.pow(1 - clamp(x), 5);
/** Overshoot then settle. s = overshoot amount (1.7 = classic back, 1.2 = subtle). */
export const backOutS = (s = 1.7): Ease => (x) => { x = clamp(x); return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
export const backOut: Ease = backOutS(1.7);
export const backIn: Ease = (x) => { x = clamp(x); const s = 1.7; return (s + 1) * x * x * x - s * x * x; };
export const elasticOut: Ease = (x) => {
  x = clamp(x);
  return x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (TAU / 3)) + 1;
};
/** CSS-style cubic-bezier easing (same curve as `cubic-bezier(x1,y1,x2,y2)`). */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    x = clamp(x);
    let t = x;
    for (let i = 0; i < 6; i++) { const e = sx(t) - x, d = dx(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
    return sy(clamp(t));
  };
}
/** The house curve: fast out of the gate, long gentle settle. Use for most entrances. */
export const houseOut: Ease = bezier(0.16, 1, 0.3, 1);
/** The house in-out: for moves between two resting places. */
export const houseInOut: Ease = bezier(0.65, 0, 0.35, 1);

/** Map t through [a,b] → [from,to] with an easing. */
export const tween = (t: number, a: number, b: number, from: number, to: number, e: Ease = houseOut): number =>
  lerp(from, to, e(seg(t, a, b)));

/** Keyframes: kf(t, [[t0, v0], [t1, v1], ...], ease). Values may be numbers or number arrays. */
export function kf(t: number, keys: [number, number][], e?: Ease): number;
export function kf(t: number, keys: [number, number[]][], e?: Ease): number[];
export function kf(t: number, keys: [number, number | number[]][], e: Ease = ease): number | number[] {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb] = keys[i], k = e((t - a) / (b - a));
      return Array.isArray(va) ? va.map((v, j) => lerp(v, (vb as number[])[j], k)) : lerp(va, vb as number, k);
    }
  }
  return keys[keys.length - 1][1];
}

// ---------- deterministic randomness --------------------------------------------------
/** Stable 0..1 value for any number. Same input, same output, every frame, every machine. */
export const hash = (i: number): number => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Stable 0..1 for a pair (seed, index). */
export const hash2 = (a: number, b: number): number => hash(a * 57.31 + b * 113.97);
/** Stable string seed → number. */
export const seedOf = (s: string | number): number => {
  if (typeof s === "number") return s;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296 * 1000;
};
/** Smooth 1-D value noise in -1..1. Low `freq` (0.1–0.5 Hz) gives slow organic drift. */
export function noise1(t: number, seed = 0, freq = 0.3): number {
  const x = t * freq + seed * 17.13, i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash2(seed, i) * 2 - 1, hash2(seed, i + 1) * 2 - 1, u);
}
/** Fractal noise: two octaves, still -1..1. Reads more natural than one sine. */
export const fbm = (t: number, seed = 0, freq = 0.3): number =>
  noise1(t, seed, freq) * 0.65 + noise1(t, seed + 9.7, freq * 2.3) * 0.35;

// ---------- rhythm --------------------------------------------------------------------
/** A beat clock. All "pulse on the beat" motion reads one shared tempo. */
export function beatClock(bpm = 120, offset = 0) {
  const BEAT = 60 / bpm;
  const pos = (t: number) => (t - offset) / BEAT;
  return {
    bpm, offset, BEAT,
    pos,
    n: (t: number) => Math.floor(pos(t)),
    /** 1 exactly on each beat, then decays. k = decay speed. */
    pulse: (t: number, k = 6) => (t < offset ? 0 : Math.exp(-frac(pos(t)) * k)),
    /** Same on eighth notes. */
    pulse2: (t: number, k = 6) => (t < offset ? 0 : Math.exp(-frac(pos(t) * 2) * k)),
    /** Time of beat number i. */
    at: (i: number) => offset + i * BEAT,
  };
}
export const wob = (t: number, f = 1, ph = 0): number => Math.sin((t * f + ph) * TAU);

// ---------- motion principles (pure functions of t) -----------------------------------
/** Damped spring kicked at t0: 0 before, then a wobble that dies away. k = damping, w = speed (rad/s). */
export const spring = (t: number, t0: number, k = 6, w = 18): number =>
  t < t0 ? 0 : Math.exp(-k * (t - t0)) * Math.sin(w * (t - t0));
/** One spring kick per event time. */
export const ring = (t: number, evs: number[], k = 6, w = 18): number => evs.reduce((s, e) => s + spring(t, e, k, w), 0);
/** Critically-damped-ish settle from 0 → 1 that starts at t0 (no oscillation below `bounce` = 0). */
export const settle = (t: number, t0: number, dur = 0.6, bounce = 0.25): number => {
  if (t <= t0) return 0;
  const x = (t - t0) / dur;
  if (bounce <= 0) return expoOut(x);
  return 1 - Math.exp(-6 * x) * Math.cos(x * Math.PI * 2 * bounce * 2);
};
/** Hold each drawing for two frames at 24 fps (12 drawings a second). Wrap t for a hand-drawn feel. */
export const onTwos = (t: number, rate = 12): number => Math.floor(t * rate + 1e-6) / rate;
/** Point on a thrown arc from p0 to p1, peaking h px above the straight line; k = 0..1 along the flight. */
export const arcPt = (p0: [number, number], p1: [number, number], h: number, k: number): [number, number] =>
  [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k) - h * 4 * k * (1 - k)];

/** A hop: crouch (anticipation), stretch on takeoff, squash on landing. Returns { dy, sq } in units of u. */
export function jump(t: number, t0: number, t1: number, h = 3): { dy: number; sq: number } {
  if (t < t0 - 0.12) return { dy: 0, sq: 0 };
  if (t < t0) return { dy: 0, sq: 0.18 * ease(seg(t, t0 - 0.12, t0)) };
  if (t < t1) { const k = (t - t0) / (t1 - t0); return { dy: -h * 4 * k * (1 - k), sq: -0.16 * Math.abs(1 - 2 * k) }; }
  const a = t - t1;
  return { dy: 0, sq: 0.22 * Math.exp(-8 * a) * Math.cos(20 * a) };
}
/** A surprise "take" peaking at t0: quick squash, big stretch up, spring back. */
export function take(t: number, t0: number, amt = 1): { sq: number; dy: number } {
  if (t < t0 - 0.1) return { sq: 0, dy: 0 };
  if (t < t0) return { sq: 0.12 * amt * ease(seg(t, t0 - 0.1, t0)), dy: 0 };
  const a = t - t0;
  return { sq: -0.26 * amt * Math.exp(-6 * a) * Math.cos(16 * a), dy: -1.2 * amt * Math.exp(-7 * a) * Math.max(0, Math.cos(9 * a)) };
}
/** Small deterministic camera shake that changes at 24 fps. Returns [dx, dy]. */
export const shakeXY = (t: number, amt: number, seed = 0): [number, number] => {
  const f = Math.floor(t * 24);
  return [(hash(f * 1.7 + seed) - 0.5) * 2 * amt, (hash(f * 2.3 + 9 + seed) - 0.5) * 2 * amt];
};
/** Decaying shake from an impact at t0. */
export const impact = (t: number, t0: number, amt = 6, dur = 0.35, seed = 0): [number, number] => {
  if (t < t0 || t > t0 + dur) return [0, 0];
  const k = 1 - (t - t0) / dur;
  const [x, y] = shakeXY(t, amt * k * k, seed);
  return [x, y];
};

// ---------- color ---------------------------------------------------------------------
const hex2 = (h: string): [number, number, number] => {
  const s = h.replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((c) => c + c).join("") : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Mix two hex colors in RGB. k = 0 → a, 1 → b. */
export function mixCol(a: string, b: string, k: number): string {
  const pa = hex2(a), pb = hex2(b), kk = clamp(k);
  const c = (i: number) => Math.round(lerp(pa[i], pb[i], kk));
  return "#" + ((1 << 24) + (c(0) << 16) + (c(1) << 8) + c(2)).toString(16).slice(1);
}
/** Hex → rgba() string with alpha. */
export function rgba(h: string, a: number): string {
  const [r, g, b] = hex2(h);
  return `rgba(${r},${g},${b},${+clamp(a).toFixed(4)})`;
}

/** Round to 2 decimals for compact, stable SVG/CSS strings. */
export const r2 = (x: number): number => Math.round(x * 100) / 100;
