// fusion/life.ts — the house motion language (motion.ts life()) as Fusion Lua expressions.
//
// Every expression evaluates the SAME formulas as motion.ts, in seconds, from the comp frame and the hub's frame
// controls: t = time / fps, a = Ctl.<In> / fps, u = Ctl.<Out> / fps. Measured M2: multi-statement Lua expressions,
// math.floor / math.sin, `Ctl.X` numbers and `Point(...)` returns all work, and houseOut / hash / fbm read back
// bit-identical to the kit (docs/FUSION.md "Motion").
//
// Mark a subtree of a drawing with life(opts, ...kids). It stays a plain SVG <g> (HyperFrames and Remotion ignore the
// data attribute). toFusion() gives each marked subtree its own Transform / Blur / gain / clip / fade and its own
// "<Name> In" / "<Name> Out" frame controls.

import { g, VNode } from "../vnode";
import { ENTER_DUR, EXIT_DUR, EnterKind, ExitKind, IdleKind } from "../motion";
import { hash, seedOf } from "../core";

/** Easings a Fusion life can use by name (a JS function cannot go into a .comp). */
export type EaseName = "houseOut" | "houseInOut" | "quartOut" | "quintOut" | "easeOut" | "easeInOut" | "easeIn" | "expoOut" | "backOut" | "ease" | "linear";

/** life() options (seconds, like BK.life) plus a name and a transform origin. */
export type FuLife = {
  name?: string; // Inspector label ("<name> In"); also the tool-name prefix (made a Lua identifier)
  at: number; // entrance start (s)
  until?: number; // exit start (s); omit = stays to the end
  enter?: EnterKind;
  enterDur?: number;
  dist?: number;
  exit?: ExitKind;
  exitDur?: number;
  idle?: IdleKind;
  idleStrength?: number;
  seed?: number | string;
  ease?: EaseName;
  /** Scale/rotate origin: design px [x, y], or percentages of the subtree's box ["50%", "0%"]. Default = box centre. */
  origin?: [number | string, number | string];
  /** Pinned box (design px, x0 y0 x1 y1) for the origin percentages and the clip looks. Default = the subtree's
   *  bounding box. The shot builder (M4) pins it, so a drawing with ports baked at another time keeps the same box. */
  box?: [number, number, number, number];
};

/** Mark a subtree with its own life. Still a valid SVG group: renderers that do not know Fusion ignore the attribute. */
export const life = (o: FuLife, ...kids: Parameters<typeof g>[1][]): VNode => g({ "data-fu-life": JSON.stringify(o) }, ...kids);

/** The life of one element, resolved to frames and to the exact BK.life() options the expressions reproduce. */
export type ResolvedLife = {
  id: string; // Lua identifier and tool-name prefix ("" = the group root)
  label: string;
  inCtl: string; // hub user control ids
  outCtl: string;
  inFrame: number;
  outFrame: number;
  /** BK.life(t, opts) with these opts gives the same look as the comp at frame t·fps (proof + sync-from-fusion). */
  opts: { at: number; until: number; enter: EnterKind; enterDur: number; dist: number; exit: ExitKind; exitDur: number; idle: IdleKind; idleStrength: number; seed: number };
  ease: EaseName;
  bbox: [number, number, number, number]; // design px
  origin: [number, number]; // design px
};

/** Lua number literal: shortest round-trip form, so seeds and baked hashes stay bit-exact (luaNum keeps only 12 digits). */
export const n = (v: number): string => {
  if (!Number.isFinite(v)) throw new Error(`fusion life: non-finite number ${v}`);
  return Object.is(v, -0) ? "0" : String(v);
};

// ---------- Lua helpers (only the ones an expression uses are written into it) -------------------------------
const BEZ = (x1: number, y1: number, x2: number, y2: number) => {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  // The same Newton solve as core.bezier: 6 steps, same tolerances.
  return `x = C(x) local t = x for i = 1, 6 do local e = ((${n(ax)}*t+${n(bx)})*t+${n(cx)})*t-x local d = (3*${n(ax)}*t+2*${n(bx)})*t+${n(cx)} if math.abs(e) < 1e-5 or math.abs(d) < 1e-6 then break end t = t-e/d end t = C(t) return ((${n(ay)}*t+${n(by)})*t+${n(cy)})*t`;
};

/** Lua helper functions; an expression gets only the ones it uses (and their deps), in this order. ports add more. */
export const HELPERS: Record<string, { deps: string[]; src: string }> = {
  C: { deps: [], src: "local function C(x) if x < 0 then return 0 elseif x > 1 then return 1 end return x end" },
  L: { deps: [], src: "local function L(a, b, k) return a+(b-a)*k end" },
  SG: { deps: ["C"], src: "local function SG(x, a, b) return C((x-a)/(b-a)) end" },
  HO: { deps: ["C"], src: `local function HO(x) ${BEZ(0.16, 1, 0.3, 1)} end` },
  HIO: { deps: ["C"], src: `local function HIO(x) ${BEZ(0.65, 0, 0.35, 1)} end` },
  SS: { deps: ["C"], src: "local function SS(x) x = C(x) return x*x*(3-2*x) end" },
  BO: { deps: ["C"], src: "local function BO(s, x) x = C(x) return 1+(s+1)*(x-1)^3+s*(x-1)^2 end" },
  EXO: { deps: ["C"], src: "local function EXO(x) x = C(x) if x == 1 then return 1 end return 1-2^(-10*x) end" },
  H: { deps: [], src: "local function H(i) local x = math.sin(i*127.1+311.7)*43758.5453 return x-math.floor(x) end" },
  N: { deps: ["H"], src: "local function N(t, s, f) local x = t*f+s*17.13 local i = math.floor(x) local u = x-i u = u*u*(3-2*u) local a = H(s*57.31+i*113.97)*2-1 local b = H(s*57.31+(i+1)*113.97)*2-1 return a+(b-a)*u end" },
  FB: { deps: ["N"], src: "local function FB(t, s, f) return N(t, s, f)*0.65+N(t, s+9.7, f*2.3)*0.35 end" },
};
/** The Lua source of the named helpers and their deps, in dependency order. */
export function helperSrc(names: Iterable<string>): string {
  const need = new Set<string>();
  const add = (h: string) => { if (need.has(h)) return; if (!HELPERS[h]) throw new Error(`fusion: unknown Lua helper ${h}`); HELPERS[h].deps.forEach(add); need.add(h); };
  for (const h of names) add(h);
  return Object.keys(HELPERS).filter((h) => need.has(h)).map((h) => HELPERS[h].src).join(" ");
}

/** Lua for each named ease, as a function of `x` (already a clamped progress). */
export const EASES: Record<EaseName, { expr: (x: string) => string; uses: string[] }> = {
  houseOut: { expr: (x) => `HO(${x})`, uses: ["HO"] },
  houseInOut: { expr: (x) => `HIO(${x})`, uses: ["HIO"] },
  quartOut: { expr: (x) => `(1-(1-${x})^4)`, uses: [] },
  quintOut: { expr: (x) => `(1-(1-${x})^5)`, uses: [] },
  easeOut: { expr: (x) => `(1-(1-${x})^3)`, uses: [] },
  easeIn: { expr: (x) => `(${x})^3`, uses: [] },
  easeInOut: { expr: (x) => `((${x}) < 0.5 and 4*(${x})^3 or 1-(-2*(${x})+2)^3/2)`, uses: [] },
  expoOut: { expr: (x) => `EXO(${x})`, uses: ["EXO"] },
  backOut: { expr: (x) => `BO(1.7, ${x})`, uses: ["BO"] },
  ease: { expr: (x) => `SS(${x})`, uses: ["SS"] },
  linear: { expr: (x) => `(${x})`, uses: [] },
};

type Side = "T" | "R" | "B" | "L";
/** The look of one life as Lua terms (merged the way motion.ts merge() does). */
type Terms = {
  op: string[]; x: string[]; y: string[]; scale: string[]; sx: string[]; sy: string[]; rot: string[]; blur: string[]; bright: string[];
  clipIn?: { side: Side; v: string } | { iris: string };
  clipOut?: { side: Side; v: string };
  uses: Set<string>;
};

function terms(r: ResolvedLife): Terms {
  const o = r.opts, d = o.dist, T: Terms = { op: [], x: [], y: [], scale: [], sx: [], sy: [], rot: [], blur: [], bright: [], uses: new Set(["C"]) };
  const use = (...h: string[]) => h.forEach((x) => T.uses.add(x));
  const E = EASES[r.ease];
  use(...E.uses);
  const K = "K", FK = "FK", p = "p";
  // ---- entrance (motion.ts enterAt) ----
  switch (o.enter) {
    case "none": break;
    case "fade": T.op.push(FK); break;
    case "rise": T.op.push(FK); T.y.push(`(1-${K})*${n(d)}`); T.blur.push(`(1-${K})*6`); break;
    case "drop": use("BO"); T.op.push(FK); T.y.push(`-(1-BO(1.3, ${p}))*${n(d)}*1.4`); break;
    case "pop": use("BO", "L"); T.op.push(`C(${p}*3)`); T.scale.push(`L(0.55, 1, BO(1.6, ${p}))`); break;
    case "snap": use("EXO", "L"); T.op.push(`C(${p}*4)`); T.scale.push(`L(1.18, 1, EXO(${p}))`); T.blur.push(`(1-EXO(${p}))*4`); T.bright.push(`L(1.6, 1, EXO(${p}))`); break;
    case "blur": use("L"); T.op.push(FK); T.scale.push(`L(1.06, 1, ${K})`); T.blur.push(`(1-${K})*22`); break;
    case "slide-left": T.op.push(FK); T.x.push(`(1-${K})*${n(d)}*2`); break;
    case "slide-right": T.op.push(FK); T.x.push(`-(1-${K})*${n(d)}*2`); break;
    case "mask-up": T.clipIn = { side: "T", v: `(1-${K})` }; T.y.push(`(1-${K})*${n(d)}*0.5`); break;
    case "mask-down": T.clipIn = { side: "B", v: `(1-${K})` }; T.y.push(`-(1-${K})*${n(d)}*0.5`); break;
    case "wipe-right": T.clipIn = { side: "R", v: `(1-${K})` }; break;
    case "wipe-left": T.clipIn = { side: "L", v: `(1-${K})` }; break;
    case "scale-x": T.sx.push(`math.max(0.0001, ${K})`); T.op.push(`C(${p}*6)`); break;
    case "scale-y": T.sy.push(`math.max(0.0001, ${K})`); T.op.push(`C(${p}*6)`); break;
    case "iris": T.clipIn = { iris: `${K}*0.75` }; break;
    case "unfold": use("HO", "SG", "L"); T.sx.push(`math.max(0.0001, HO(SG(${p}, 0, 0.55)))`); T.sy.push(`L(0.04, 1, HO(SG(${p}, 0.4, 1)))`); T.op.push(`C(${p}*5)`); break;
  }
  // ---- idle (motion.ts idle), strength k = idleStrength × ramp ----
  const idle = (kind: IdleKind, s: number, k: string) => {
    const hs = n(hash(s)), TAU = n(Math.PI * 2);
    switch (kind) {
      case "still": return;
      case "float": use("FB"); T.x.push(`FB(t, ${n(s)}, 0.18)*2.5*${k}`); T.y.push(`FB(t, ${n(s)}+3.3, 0.22)*4*${k}`); return;
      case "breathe": T.scale.push(`(1+math.sin((t*0.28+${hs})*${TAU})*0.008*${k})`); return;
      case "drift": use("FB"); T.x.push(`FB(t, ${n(s)}, 0.09)*6*${k}`); T.y.push(`FB(t, ${n(s)}+1.7, 0.11)*4*${k}`); return;
      case "sway": use("FB"); T.rot.push(`FB(t, ${n(s)}, 0.15)*0.6*${k}`); T.y.push(`FB(t, ${n(s)}+2.1, 0.2)*2*${k}`); return;
      case "hover": T.y.push(`math.sin((t*0.45+${hs})*${TAU})*5*${k}`); T.rot.push(`math.sin((t*0.45+${hs}+0.25)*${TAU})*0.35*${k}`); return;
      case "card": idle("float", s, `(0.8*${k})`); idle("breathe", s + 5, `(0.7*${k})`); return;
    }
  };
  if (o.idle !== "still") { use("SS"); idle(o.idle, o.seed, "k"); }
  // ---- exit (motion.ts exitAt, dist 24), identity at q = 0 ----
  const QK = "(q^3)", QF = "(1-SS(q))";
  use("SS");
  switch (o.exit) {
    case "none": break;
    case "fade": T.op.push(QF); break;
    case "sink": T.op.push(QF); T.y.push(`${QK}*24`); break;
    case "lift": T.op.push(QF); T.y.push(`-${QK}*24`); break;
    case "shrink": use("L"); T.op.push(QF); T.scale.push(`L(1, 0.85, ${QK})`); break;
    case "blur": use("L"); T.op.push(QF); T.blur.push(`${QK}*16`); T.scale.push(`L(1, 1.04, ${QK})`); break;
    case "wipe-right": use("HIO"); T.clipOut = { side: "L", v: "HIO(q)" }; break;
    case "wipe-left": use("HIO"); T.clipOut = { side: "R", v: "HIO(q)" }; break;
    case "mask-down": use("HIO"); T.clipOut = { side: "T", v: "HIO(q)" }; T.y.push(`${QK}*24*0.5`); break;
  }
  return T;
}

/** Blur: Gaussian sigma (design px) = 1.145 × XBlurSize (measured M2 on a 3840-wide frame). */
export const BLUR_SIGMA_PER_SIZE = 1.145;
/** Clip boxes are the subtree's bbox grown by this much (px), so strokes and anti-aliasing at the edge are not cut. */
export const CLIP_PAD = 4;

export type LifeExprs = {
  center?: string; // Transform Center (Point)
  size?: string; // Transform Size
  xSize?: string; // Transform XSize / YSize (UseSizeAndAspect = 0)
  ySize?: string;
  angle?: string;
  blur?: string; // Blur XBlurSize
  gain?: string; // BrightnessContrast Gain
  blend: string; // Merge Blend
  rectMask?: { center: string; width: string; height: string };
  irisMask?: { center: [number, number]; size: string };
  warnings: string[];
};

/** All Lua expressions for one element. `hub` is the tool that holds the In/Out user controls. */
export function lifeExprs(r: ResolvedLife, fps: number, hub = "Ctl"): LifeExprs {
  const T = terms(r), o = r.opts, warnings: string[] = [];
  const D = o.enterDur, ED = o.exitDur;
  const E = EASES[r.ease];
  const pre = [
    `local t = time/${n(fps)}`,
    `local a = ${hub}.${r.inCtl}/${n(fps)}`,
    `local u = ${hub}.${r.outCtl}/${n(fps)}`,
    D > 0 ? `local p = C((t-a)/${n(D)})` : "local p = 0",
    `local K = ${E.expr("p")}`,
    "local FK = 1-(1-p)^2",
    // life(): before the entrance only the p = 0 pose (no idle, no exit).
    ED > 0 ? `local q = 0 if t >= a then q = C((t-u)/${n(ED)}) end` : "local q = 0",
    `local X = t >= u and t >= a`,
    o.idle !== "still" ? `local k = ${n(o.idleStrength)}*SS((t-(a+${n(D)}*0.6))/0.8)` : "",
  ].filter(Boolean).join(" ");
  const helpers = (extra: string[] = []) => helperSrc([...T.uses, ...extra]);
  const ex = (body: string, extra: string[] = []) => `: ${helpers(extra)} ${pre} return ${body}`;
  const sum = (a: string[]) => (a.length ? a.join(" + ") : "0");
  const prod = (a: string[]) => (a.length ? a.map((x) => `(${x})`).join("*") : "1");

  const out: LifeExprs = { blend: ex(`C(${prod(T.op)})`), warnings };
  if (T.x.length || T.y.length) out.center = ex(`Point(0.5 + (${sum(T.x)})/1920, 0.5 - (${sum(T.y)})/1080)`);
  if (T.sx.length || T.sy.length) {
    out.xSize = ex(`${prod(T.scale)}*${prod(T.sx)}`);
    out.ySize = ex(`${prod(T.scale)}*${prod(T.sy)}`);
  } else if (T.scale.length) out.size = ex(prod(T.scale));
  if (T.rot.length) out.angle = ex(`-(${sum(T.rot)})`);
  if (T.blur.length) out.blur = ex(`(${sum(T.blur)})/${n(BLUR_SIGMA_PER_SIZE)}`);
  if (T.bright.length) out.gain = ex(prod(T.bright));

  const [x0, y0, x1, y1] = r.bbox, P = CLIP_PAD;
  const bx0 = x0 - P, by0 = y0 - P, w = x1 - x0 + 2 * P, h = y1 - y0 + 2 * P;
  if (T.clipIn && "iris" in T.clipIn) {
    // circle(r% at 50% 50%): r% of sqrt(w² + h²) / sqrt(2). EllipseMask Width/Height are fractions of image WIDTH (M2).
    const ref = Math.sqrt(w * w + h * h) / Math.SQRT2;
    out.irisMask = { center: [(bx0 + w / 2) / 1920, 1 - (by0 + h / 2) / 1080], size: ex(`2*(${T.clipIn.iris})*${n(ref)}/1920`) };
    if (T.clipOut) warnings.push(`${r.label || "group"}: an iris entrance with a clip exit (${o.exit}) cannot be drawn; the exit clip is dropped`);
  } else if (T.clipIn || T.clipOut) {
    // inset(T R B L) of the box. Before the exit only the entrance clip; from the exit on only the exit clip (merge(): last clip wins).
    const side = (s: Side) => {
      const i = T.clipIn && "side" in T.clipIn && T.clipIn.side === s ? T.clipIn.v : "0";
      const e = T.clipOut && T.clipOut.side === s ? T.clipOut.v : "0";
      return T.clipOut ? (i === e ? i : `(X and ${e} or ${i})`) : i;
    };
    const ins = `local cT = ${side("T")} local cR = ${side("R")} local cB = ${side("B")} local cL = ${side("L")} ` +
      `local ax = ${n(bx0)}+cL*${n(w)} local bx = ${n(bx0 + w)}-cR*${n(w)} local ay = ${n(by0)}+cT*${n(h)} local by = ${n(by0 + h)}-cB*${n(h)}`;
    const mk = (body: string) => `: ${helpers()} ${pre} ${ins} return ${body}`;
    // RectangleMask: Width is a fraction of image width, Height a fraction of image HEIGHT (measured M2).
    out.rectMask = {
      center: mk("Point((ax+bx)/2/1920, 1-(ay+by)/2/1080)"),
      width: mk("math.max(0, bx-ax)/1920"),
      height: mk("math.max(0, by-ay)/1080"),
    };
  }
  return out;
}

/** Resolve a FuLife (seconds) to frames + the exact BK.life() options. bbox = the subtree's box in design px. */
export function resolveLife(o: Partial<FuLife>, id: string, fps: number, duration: number, bbox: [number, number, number, number], frames?: { inFrame: number; outFrame?: number }): ResolvedLife {
  if (o.box) bbox = o.box;
  const enter = o.enter ?? "rise", exit = o.exit ?? "fade";
  const inFrame = frames ? frames.inFrame : Math.round((o.at ?? 0) * fps);
  const outFrame = frames ? frames.outFrame ?? duration : o.until != null ? Math.round(o.until * fps) : duration;
  const [x0, y0, x1, y1] = bbox, w = x1 - x0, h = y1 - y0;
  const pc = (v: number | string | undefined, base: number, size: number, def: number) =>
    v == null ? base + size * def : typeof v === "string" && v.trim().endsWith("%") ? base + (size * parseFloat(v)) / 100 : Number(v);
  const origin: [number, number] = [pc(o.origin?.[0], x0, w, 0.5), pc(o.origin?.[1], y0, h, 0.5)];
  return {
    id, label: o.name ?? id,
    inCtl: id ? `${id}In` : "InFrame", outCtl: id ? `${id}Out` : "OutFrame",
    inFrame, outFrame,
    opts: {
      at: inFrame / fps, until: outFrame / fps, enter, enterDur: o.enterDur ?? ENTER_DUR[enter], dist: o.dist ?? 28,
      exit, exitDur: o.exitDur ?? EXIT_DUR[exit], idle: o.idle ?? "still", idleStrength: o.idleStrength ?? 1,
      seed: seedOf(o.seed ?? o.at ?? inFrame / fps),
    },
    ease: o.ease ?? "houseOut",
    bbox, origin,
  };
}

/** A Lua identifier from a label ("Row 2" → "Row2"). */
export const luaId = (s: string): string => {
  const x = s.replace(/[^A-Za-z0-9_]/g, "");
  return /^[A-Za-z]/.test(x) ? x : "E" + x;
};
