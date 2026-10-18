// fusion/spec.ts — shot specs: a shot as JSON, not code. tools/fusion/build-comp.mjs turns one into a .comp.
//
//   { "name": "S03a_Fall", "fps": 23.976, "frames": 120,
//     "beats": "../hyperframes/clips/my-clip/beats.json", "start": 12.5,
//     "background": { "house": true },
//     "elements": [
//       { "port": "meterPanel", "name": "Cost", "x": 300, "y": 420, "w": 1320, "label": "cost to spin up a prototype",
//         "level": { "at": "@fall", "until": "@zero", "from": 30, "to": 0 } },
//       { "recipe": "monoText", "args": [960, 200, "caption", 28], "life": { "at": "@frame", "enter": "rise" } } ] }
//
// Beats are seconds (numbers) or cue references (strings that start with "@"): "@fall" = the cue's time in the beat
// sheet, minus `start` (the clip time of comp frame 0). "@fall+0.2" / "@fall-3f" add seconds or frames.
// "@roll..@land" is a span (seconds from the first to the second). Every reference is snapped to a whole frame of fps,
// so the comp's controls, the JS reference and the sound all use the same frame.
// Inside a port's options a ramp may give `until` instead of `dur` (dur = until − at).
// Palette tokens: "$accent", "$accent2", "$bgRaised", … = BK.C colours; "$mono", "$sans" = BK.FONT families.
//
// Element kinds (each may have `life` = fusion life() options, `transform`, `opacity`, `name`):
//   { port: kind, ...opts }            a recipe port (kit/src/fusion/ports.ts): live label / beats in Fusion
//   { recipe: name, args?: [...], ...opts }   a kit recipe, drawn baked (BK.<name>(...args) or BK.<name>(opts))
//   { svg: tag, attrs, content?, kids? }      one SVG element ("content" = text content)
//   { group: [elements] }              a group
//   { layer: "<clip dir>", name, at, file, frames, fileFrames?, pivot?, source?, cues? }   a baked movie layer
//                                      (kit/src/fusion/layer.ts). The builder reads the layer clip's beats.json and fills
//                                      frames / pivot / cues; `at` (a cue reference) puts layer frame 0 on that comp frame

import { h, g, VNode } from "../vnode";
import * as R from "../recipes";
import { C, FONT } from "../brand";
import { glowField, gridField } from "../ambient";
import { Look, life as lifeLook } from "../motion";
import { FuLife, life, resolveLife, ResolvedLife } from "./life";
import { port, portAt, PORTS } from "./ports";
import { IDENT, Mat, mul, parseTransform, translate } from "./svg";
import { EASE_JS } from "./luax";
import { movieLayer, MovieLayer } from "./layer";
import { Motion, rootLife } from "./macro";

export type SpecSheet = { id?: string; fps?: number; duration?: number; cues: { id: string; t: number }[] };
export type SpecEl = {
  port?: string; recipe?: string; args?: unknown[]; svg?: string; attrs?: Record<string, unknown>; content?: string; kids?: SpecEl[];
  group?: SpecEl[]; layer?: string; transform?: string; opacity?: number; name?: string; note?: string;
  life?: Partial<FuLife> & Record<string, unknown>;
  [k: string]: unknown;
};
export type SpecMotion = { at?: number | string; until?: number | string; enter?: Motion["enter"]; exit?: Motion["exit"]; idle?: Motion["idle"]; enterDur?: number | string; exitDur?: number | string; idleStrength?: number; seed?: number | string; ease?: Motion["ease"] };
export type ShotSpec = {
  name: string;
  fps: number; // the TARGET timeline's rate
  frames?: number; // comp length (or seconds)
  seconds?: number;
  start?: number; // clip time (s) of comp frame 0; cue references are clip times
  beats?: string | SpecSheet; // a beats.json path (resolved by the builder, relative to the spec file) or the sheet itself
  background?: string | { color?: string; house?: boolean | { grid?: boolean; glow?: boolean; seed?: number } };
  motion?: SpecMotion | false; // the group's own life (seconds or cue refs). Default: there, no entrance, Out = the end
  anchor?: [number, number];
  sample?: number[]; // comp frames for the offline and parity checks (default: around every beat)
  textNames?: string[];
  domain?: number | false; // toFusion domain: crop each life to its box + this many px before its motion tools
  elements: SpecEl[];
};

/** One use of a beat in a spec: where, which cue, and the frame it became. */
export type BeatUse = { path: string; ref: string; cue?: string; cueT?: number; offset: number; seconds: number; frame: number; span?: [number, number]; warn?: string };
export type ResolvedSpec = Omit<ShotSpec, "beats" | "motion"> & { frames: number; motion: Motion | false; beats?: undefined };
export type ResolveResult = { spec: ResolvedSpec; beats: BeatUse[]; warnings: string[] };

const isRef = (v: unknown): v is string => typeof v === "string" && v.startsWith("@");

/** Read one cue reference ("@id", "@id+0.2", "@id-3f") → shot seconds (snapped) and its parts. */
export function readRef(ref: string, sheet: SpecSheet | undefined, start: number, fps: number): { cue: string; cueT: number; offset: number; frame: number } {
  if (!sheet) throw new Error(`beat reference ${ref} but the spec has no beat sheet`);
  const body = ref.slice(1);
  const ids = new Map(sheet.cues.map((c) => [c.id, c.t]));
  let cue = body, off = 0;
  if (!ids.has(body)) {
    // the longest cue id followed by +n / -n (seconds) or +nf / -nf (frames); cue ids may contain "-"
    let found = false;
    for (let i = body.length - 1; i > 0; i--) {
      if (body[i] !== "+" && body[i] !== "-") continue;
      const m = /^([+-])(\d*\.?\d+)(f?)$/.exec(body.slice(i));
      if (m && ids.has(body.slice(0, i))) {
        cue = body.slice(0, i);
        off = (m[1] === "-" ? -1 : 1) * Number(m[2]) * (m[3] ? 1 / fps : 1);
        found = true;
        break;
      }
    }
    if (!found) throw new Error(`beat reference ${ref}: no cue "${body}" in sheet ${sheet.id ?? ""} (cues: ${[...ids.keys()].join(", ")})`);
  }
  const cueT = ids.get(cue)!;
  return { cue, cueT, offset: off, frame: Math.round((cueT + off - start) * fps) };
}

/** Resolve every beat reference in a spec to seconds (snapped to frames of fps) and list each use. */
export function resolveSpec(spec: ShotSpec, sheet?: SpecSheet, opts: { shift?: { use: number; frames: number } } = {}): ResolveResult {
  const fps = spec.fps;
  if (!(fps > 0)) throw new Error(`spec ${spec.name}: fps is required`);
  const frames = spec.frames ?? (spec.seconds != null ? Math.round(spec.seconds * fps) : NaN);
  if (!(frames > 0)) throw new Error(`spec ${spec.name}: frames (or seconds) is required`);
  const start = spec.start ?? 0;
  const sh = typeof spec.beats === "object" ? spec.beats : sheet;
  const beats: BeatUse[] = [], warnings: string[] = [];
  const where = (f: number) => (f < 0 ? `before the comp's first frame (${f})` : f > frames - 1 ? `after the comp's last frame (${f} > ${frames - 1})` : "");
  // opts.shift moves ONE use (by index) by some frames: the builder finds the controls each beat drives by diffing
  const one = (ref: string, path: string): number => {
    const dx = opts.shift && opts.shift.use === beats.length ? opts.shift.frames : 0;
    const r0 = one0(ref, path);
    return r0 + dx / fps;
  };
  const one0 = (ref: string, path: string): number => {
    const sp = ref.split("..");
    if (sp.length === 2 && isRef(sp[0]) && isRef(sp[1])) {
      const a = readRef(sp[0], sh, start, fps), b = readRef(sp[1], sh, start, fps);
      const s = (b.frame - a.frame) / fps;
      beats.push({ path, ref, cue: `${a.cue}..${b.cue}`, offset: 0, seconds: s, frame: b.frame - a.frame, span: [a.frame, b.frame] });
      if (s < 0) warnings.push(`${path}: span ${ref} is negative (${b.frame - a.frame} frames)`);
      return s;
    }
    const r = readRef(ref, sh, start, fps);
    const w = where(r.frame);
    beats.push({ path, ref, cue: r.cue, cueT: r.cueT, offset: r.offset, seconds: r.frame / fps, frame: r.frame, warn: w || undefined });
    if (w) warnings.push(`${path}: ${ref} lands ${w}: that beat is not seen in this shot`);
    return r.frame / fps;
  };
  const walk = (v: unknown, path: string): unknown => {
    if (isRef(v)) return one(v, path);
    if (typeof v === "string" && /^\$\w+$/.test(v)) {
      const k = v.slice(1), tok = (C as Record<string, string>)[k] ?? (FONT as Record<string, string>)[k];
      if (tok == null) throw new Error(`${path}: unknown brand token ${v} (colours: ${Object.keys(C).join(", ")}; fonts: ${Object.keys(FONT).join(", ")})`);
      return tok;
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`));
    if (v && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const k in v as Record<string, unknown>) o[k] = walk((v as Record<string, unknown>)[k], path ? `${path}.${k}` : k);
      return o;
    }
    return v;
  };
  // ramps inside port options: { at, until } → { at, dur }
  const untilToDur = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(untilToDur);
    if (v && typeof v === "object") {
      const o = { ...(v as Record<string, unknown>) };
      for (const k in o) o[k] = untilToDur(o[k]);
      if (typeof o.at === "number" && typeof o.until === "number" && o.dur == null) { o.dur = (o.until as number) - (o.at as number); delete o.until; }
      return o;
    }
    return v;
  };
  const els = (walk(spec.elements, "elements") as SpecEl[]).map(function fix(e: SpecEl): SpecEl {
    if (e.group) return { ...e, group: e.group.map(fix) };
    if (!e.port) return e;
    const { life: lf, ...rest } = e;
    return { ...(untilToDur(rest) as SpecEl), ...(lf ? { life: lf } : {}) };
  });
  const mo = spec.motion === false ? false : (walk(spec.motion ?? {}, "motion") as Record<string, unknown>);
  const motion: Motion | false = mo === false ? false : {
    inFrame: Math.round(((mo.at as number) ?? 0) * fps),
    outFrame: mo.until != null ? Math.round((mo.until as number) * fps) : frames,
    enter: (mo.enter as Motion["enter"]) ?? "none", idle: (mo.idle as Motion["idle"]) ?? "still", exit: (mo.exit as Motion["exit"]) ?? "fade",
    enterDur: mo.enterDur as number | undefined, exitDur: mo.exitDur as number | undefined, idleStrength: mo.idleStrength as number | undefined,
    seed: mo.seed as number | undefined, ease: mo.ease as Motion["ease"],
  };
  const { beats: _b, motion: _m, ...base } = spec;
  void _b; void _m;
  return { spec: { ...base, frames, motion, elements: els }, beats, warnings };
}

const SKIP = new Set(["port", "recipe", "args", "svg", "attrs", "content", "kids", "group", "transform", "opacity", "life", "note"]);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const RECIPES = R as unknown as Record<string, (...a: any[]) => VNode | null>;

/** The background of a shot: a solid colour, or the house look (bg + glow field + grid, frozen at t = 0). */
export function shotBackground(b: ShotSpec["background"]): VNode | null {
  if (!b) return null;
  if (typeof b === "string") return h("rect", { x: 0, y: 0, width: 1920, height: 1080, fill: b });
  const hs = b.house === true ? {} : b.house || null;
  return g({},
    h("rect", { x: 0, y: 0, width: 1920, height: 1080, fill: b.color ?? C.bg }),
    hs && hs.glow !== false ? glowField(0, { seed: hs.seed }) : null,
    hs && hs.grid !== false ? gridField(0, { seed: hs.seed, strength: 0.8 }) : null);
}

/** One spec element → a kit drawing node (ports marked, lives marked). */
export function specNode(e: SpecEl): VNode | null {
  const opts: Record<string, unknown> = {};
  for (const k in e) if (!SKIP.has(k)) opts[k] = e[k];
  let n: VNode | null;
  if (e.layer != null) {
    const L = e as unknown as MovieLayer & { layer: string };
    if (typeof L.at !== "number" || !L.file || !(L.frames > 0)) throw new Error(`spec: layer ${e.name ?? e.layer} needs at, file and frames (the builder fills them from the layer clip)`);
    return movieLayer({ name: e.name ?? "Layer", file: L.file, frames: L.frames, fileFrames: L.fileFrames, at: L.at, pivot: L.pivot, source: L.source, cues: L.cues, sheet: L.sheet });
  }
  if (e.port) {
    if (!PORTS[e.port]) throw new Error(`spec: unknown port ${e.port} (ports: ${Object.keys(PORTS).join(", ")})`);
    n = port(e.port, opts);
  } else if (e.recipe) {
    const fn = RECIPES[e.recipe];
    if (typeof fn !== "function") throw new Error(`spec: unknown recipe ${e.recipe}`);
    n = e.args ? fn(...e.args) : fn(opts);
  } else if (e.group) n = g({}, ...e.group.map(specNode));
  else if (e.svg) n = h(e.svg, (e.attrs ?? {}) as Record<string, string | number>, ...(e.kids ? e.kids.map(specNode) : e.content != null ? [e.content] : []));
  else throw new Error(`spec: an element needs port, recipe, group or svg (${JSON.stringify(e).slice(0, 80)})`);
  if (!n) return null;
  if (e.transform != null || e.opacity != null) n = g({ transform: e.transform, opacity: e.opacity }, n);
  if (e.life) n = life({ ...e.life, name: (e.life.name as string | undefined) ?? e.name } as FuLife, n);
  return n;
}

/** The absolute bounding box of a node drawn under matrix M (design px). */
const boxOf = (n: VNode, M: Mat): [number, number, number, number] => {
  const w = M === IDENT ? n : g({ transform: `matrix(${M.join(" ")})` }, n);
  return translate(w, { frame: { duration: 1 } }).bbox;
};

/** Walk a tree with the accumulated matrix; `fn` may replace a node (return undefined to keep walking). */
function mapTree(n: VNode, fn: (n: VNode, M: Mat) => VNode | null | undefined, M: Mat = IDENT): VNode | null {
  const r = fn(n, M);
  if (r !== undefined) return r;
  const Mn = n.attrs.transform ? mul(M, parseTransform(String(n.attrs.transform))) : M;
  return { ...n, kids: n.kids.map((k) => (typeof k === "string" ? k : mapTree(k, fn, Mn))).filter((k): k is VNode | string => k != null) };
}

const lifeOf = (n: VNode): FuLife | null => {
  const a = n.attrs["data-fu-life"];
  return a == null || a === false ? null : (JSON.parse(String(a)) as FuLife);
};

/**
 * Pin every life's box and origin (design px) from THIS drawing (ports at their final pose). A drawing with the ports
 * baked at another time (the known-good comps, the JS reference) then moves about the same origin and clips the same box.
 */
export function pinLives(n: VNode, M: Mat = IDENT): VNode {
  const Mn = n.attrs.transform ? mul(M, parseTransform(String(n.attrs.transform))) : M;
  let attrs = n.attrs;
  const o = lifeOf(n);
  if (o && !o.box) {
    const box = boxOf(n, M);
    attrs = { ...attrs, "data-fu-life": JSON.stringify({ ...o, box, origin: resolveLife(o, "", 30, 1, box).origin }) };
  }
  return { ...n, attrs, kids: n.kids.map((k) => (typeof k === "string" ? k : pinLives(k, Mn))) };
}

/** A resolved spec → its drawing: background, then the elements, with every life pinned. */
export function shotTree(rs: ResolvedSpec): VNode {
  return pinLives(g({}, shotBackground(rs.background), ...rs.elements.map(specNode)));
}

/** Replace every port by its JS drawing at time t (beats snapped to fps). Lives stay marked. */
export function bakePorts(tree: VNode, t: number, fps: number): VNode {
  return mapTree(tree, (n) => {
    const a = n.attrs["data-fu-port"];
    if (a == null || a === false) return undefined;
    const s = JSON.parse(String(a)) as { kind: string; o: unknown };
    const { "data-fu-port": _p, ...attrs } = n.attrs;
    void _p;
    return g(attrs, portAt(s.kind, s.o, t, fps));
  })!;
}

const n3 = (v: number) => Math.round(v * 1e4) / 1e4;
const inv = (m: Mat): Mat => {
  const d = m[0] * m[3] - m[1] * m[2];
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
const apM = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** CSS clip-path inset() → [top, right, bottom, left] fractions. */
const insetOf = (s: string): number[] | null => {
  const m = /^inset\(([^)]*)\)$/.exec(s.trim());
  if (!m) return null;
  const v = m[1].trim().split(/\s+/).map((x) => parseFloat(x) / 100 || 0);
  return v.length === 1 ? [v[0], v[0], v[0], v[0]] : v.length === 2 ? [v[0], v[1], v[0], v[1]] : v.length === 3 ? [v[0], v[1], v[2], v[1]] : v;
};

/** Wrap a node in the SVG equivalent of a life look, the way toFusion chains it: clip → transform → blur/gain → opacity. */
function wrapLook(node: VNode, L: Look, lf: ResolvedLife, M: Mat, defs: VNode[], uid: { n: number }): VNode {
  const Mi = inv(M);
  let n = node;
  const [x0, y0, x1, y1] = lf.bbox, P = 4, bx0 = x0 - P, by0 = y0 - P, w = x1 - x0 + 2 * P, hh = y1 - y0 + 2 * P;
  if (L.clip && L.clip !== "none") {
    const id = `fuclip${uid.n++}`;
    const ins = insetOf(L.clip);
    let shape: VNode | null = null;
    if (ins) {
      const ax = bx0 + ins[3] * w, bx = bx0 + w - ins[1] * w, ay = by0 + ins[0] * hh, by = by0 + hh - ins[2] * hh;
      const pts = [[ax, ay], [Math.max(ax, bx), ay], [Math.max(ax, bx), Math.max(ay, by)], [ax, Math.max(ay, by)]].map(([x, y]) => apM(Mi, x, y));
      shape = h("polygon", { points: pts.map((p) => `${n3(p[0])},${n3(p[1])}`).join(" ") });
    } else {
      const m = /circle\(([\d.]+)%/.exec(L.clip);
      if (m) {
        const ref = Math.sqrt(w * w + hh * hh) / Math.SQRT2, r = (parseFloat(m[1]) / 100) * ref;
        const c = apM(Mi, bx0 + w / 2, by0 + hh / 2), s = Math.hypot(Mi[0], Mi[1]);
        shape = h("circle", { cx: n3(c[0]), cy: n3(c[1]), r: n3(r * s) });
      }
    }
    if (shape) { defs.push(h("clipPath", { id }, shape)); n = g({ "clip-path": `url(#${id})` }, n); }
  }
  const S = L.scale ?? 1, sx = S * (L.sx ?? 1), sy = S * (L.sy ?? 1), rot = ((L.rot ?? 0) * Math.PI) / 180;
  const [ox, oy] = lf.origin, c = Math.cos(rot), s = Math.sin(rot);
  // T_abs = translate(o + d) · rotate · scale · translate(−o), in absolute px; local = M⁻¹ · T_abs · M
  const T: Mat = mul(mul(mul([1, 0, 0, 1, ox + (L.x ?? 0), oy + (L.y ?? 0)], [c, s, -s, c, 0, 0]), [sx, 0, 0, sy, 0, 0]), [1, 0, 0, 1, -ox, -oy]);
  const Tl = mul(mul(Mi, T), M);
  if (Tl.some((v, i) => Math.abs(v - IDENT[i]) > 1e-9)) n = g({ transform: `matrix(${Tl.map(n3).join(" ")})` }, n);
  const blur = L.blur ?? 0, br = L.bright ?? 1;
  const outer: Record<string, string | number | undefined> = {};
  if (blur > 0.01 || Math.abs(br - 1) > 1e-4) {
    const id = `fufx${uid.n++}`, k = Math.hypot(M[0], M[1]) || 1, fx: VNode[] = [];
    if (blur > 0.01) fx.push(h("feGaussianBlur", { stdDeviation: n3(blur / k) }));
    if (Math.abs(br - 1) > 1e-4) fx.push(h("feComponentTransfer", {}, ...["R", "G", "B"].map((ch) => h(`feFunc${ch}`, { type: "linear", slope: n3(br) }))));
    defs.push(h("filter", { id, filterUnits: "userSpaceOnUse", x: -4000, y: -4000, width: 12000, height: 12000, "color-interpolation-filters": "sRGB" }, ...fx));
    outer.filter = `url(#${id})`;
  }
  const op = Math.max(0, Math.min(1, L.opacity ?? 1));
  if (op < 1) outer.opacity = n3(op);
  return Object.keys(outer).length ? g(outer, n) : n;
}

export type DrawAtOpts = { fps: number; duration: number; motion?: Motion | false; anchor?: [number, number] };

/** The JS reference of a comp at time t: ports drawn at t, every life (and the group's own life) applied as SVG. */
export function drawAt(tree: VNode, t: number, o: DrawAtOpts): VNode {
  const defs: VNode[] = [], uid = { n: 0 };
  let hasLives = false;
  const draw = (n: VNode, M: Mat): VNode => {
    const Mn = n.attrs.transform ? mul(M, parseTransform(String(n.attrs.transform))) : M;
    const fo = lifeOf(n);
    const node: VNode = { ...n, attrs: fo ? { ...n.attrs, "data-fu-life": undefined } : n.attrs, kids: n.kids.map((k) => (typeof k === "string" ? k : draw(k, Mn))) };
    if (!fo) return node;
    hasLives = true;
    const lf = resolveLife(fo, "", o.fps, o.duration, fo.box ?? boxOf(n, M));
    return wrapLook(node, lifeLook(t, { ...lf.opts, ease: EASE_JS[lf.ease] }), lf, M, defs, uid);
  };
  const lived = draw(bakePorts(tree, t, o.fps), IDENT);
  const bbox = translate(tree, { frame: { duration: o.duration } }).bbox;
  const anchor = o.anchor ?? [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  const root = rootLife({ motion: o.motion, duration: o.duration, fps: o.fps, anchor, bbox, hasLives });
  const out = wrapLook(lived, lifeLook(t, { ...root.opts, ease: EASE_JS[root.ease] }), root, IDENT, defs, uid);
  return defs.length ? g({}, h("defs", {}, ...defs), out) : out;
}

/** The JS drawing of a resolved spec at comp frame f (what the HyperFrames preview draws). */
export function shotAt(rs: ResolvedSpec, tree: VNode, f: number): VNode {
  return drawAt(tree, f / rs.fps, { fps: rs.fps, duration: rs.frames, motion: rs.motion, anchor: rs.anchor });
}
