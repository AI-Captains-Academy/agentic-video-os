// fusion/macro.ts — wrap a translated drawing in a group (macro) with published controls, and lint the result.
//
// Group layout (M2):
//   Ctl   transparent full-frame Background = the base of every merge + the hub of user controls
//         (In Frame, Out Frame, Scale, and "<Name> In" / "<Name> Out" per life()). Expressions read Ctl.<id>.
//   per element (the root drawing, and every subtree marked with fusion life()):
//     <E>Mrg…  its own layers and child elements, stacked over Ctl in draw order
//     <E>Cut   Merge over Ctl with a RectangleMask / EllipseMask = the clip looks (mask-up, wipe, iris), local coords
//     <E>Mo    Transform: the life's x / y / scale / sx / sy / rot about its origin (Lua expressions)
//     <E>Blur  Blur (blur looks) · <E>Br BrightnessContrast Gain (bright looks)
//     <E>Fade  Merge over the parent's stack; Blend = the life's opacity
//   Root only: Xf Transform after Mo — published "Position" (offset; 0.5, 0.5 = as drawn) and Size = Ctl.Scale.
//   "Fade" (the root's) is the group output and MediaOut's source.
//
// Published: Position, Scale, In Frame, Out Frame, <Name> In / Out per life, every text run ("Text 1"…), every
// distinct colour (one swatch per colour; other tools with the same colour follow it by expression).

import type { VNode } from "../vnode";
import { C } from "../brand";
import { EXIT_DUR, EnterKind, ExitKind, IdleKind } from "../motion";
import { Frame, Group, Published, Tool, UserControl, USER_CONTROL_LIMIT, L, V, X, autoPos, background, compText, merge, sMerge, sRender, transform } from "./tools";
import { buildPort, PortInfo, PORTS, portId } from "./ports";
import { Layer, PROVEN_FONTS, translate } from "./svg";
import { lua } from "./setting";
import { center, hexOf, parseColor, RGBA } from "./units";
import { EaseName, FuLife, lifeExprs, luaId, resolveLife, ResolvedLife } from "./life";
import { LayerInfo, layerTools } from "./layer";

/** The group's own life (the drawing outside any life() subtree), in comp frames. */
export type Motion = {
  inFrame: number; // entrance start (comp frame; 0 = first frame of the timeline item)
  outFrame?: number; // exit start; omit = stays to the end
  enter?: EnterKind; // default "rise" (or "none" when the drawing has life() subtrees)
  enterDur?: number; // seconds, like BK.life
  dist?: number;
  exit?: ExitKind; // default "fade"
  exitDur?: number; // seconds
  idle?: IdleKind; // default "card" (or "still" when the drawing has life() subtrees)
  idleStrength?: number;
  seed?: number | string;
  ease?: EaseName;
};

export type ToFusionOpts = {
  name?: string; // group name (default "Broll")
  duration: number; // comp length in frames
  fps?: number; // the TARGET timeline's frame rate (life() times are seconds). Default 23.976 + a warning
  width?: number;
  height?: number;
  anchor?: [number, number]; // design px; the group's scale origin. Default = centre of the drawing's bounding box
  motion?: Motion | false; // the group's own life (see Motion). false = no group motion (life() subtrees still move)
  publishText?: boolean; // default true
  publishColors?: boolean; // default true
  textNames?: string[]; // Inspector labels for the text runs, in draw order
  /** Crop each life's image to its box (+ this many px) before its motion tools (Fusion SetDomain), so the
   *  Transform / Blur / Fade work only on that region. false / omitted = full frame (M4 cost probe). */
  domain?: number | false;
};

export type FusionResult = {
  comp: string; group: Group; warnings: string[]; lint: string[]; bbox: [number, number, number, number];
  /** Every life in the comp (root first): its controls, frames, and the BK.life() opts that give the same look. */
  lives: ResolvedLife[];
  /** Every recipe port in the comp: id, kind, its hub control ids, and the resolved options (beats snapped to frames). */
  ports: PortInfo[];
  /** Every movie layer (M6): its id, "<Id>At" control, frames, source tool and the layer's sound cues (layer time). */
  layers: LayerInfo[];
  /** Top-level tools outside the group (the layers' MediaIn / Loader: a Loader inside a group fails the render). */
  outer: Tool[];
  fps: number;
};

const BRAND_NAMES: Record<string, string> = Object.fromEntries(
  (Object.keys(C) as (keyof typeof C)[]).map((k) => [C[k].toLowerCase(), k.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())]),
);

type El = { life: ResolvedLife; items: (Layer | El)[] };
const isEl = (x: Layer | El): x is El => "items" in x;

const colorInputs = (t: Tool): [string, string, string] | null =>
  // Glow gradients keep their colour in the Gradient stops, so they are not published (baked in M1).
  t.type === "TextPlus" ? ["Red1", "Green1", "Blue1"] : t.type === "Background" ? (t.inputs.TopLeftRed ? ["TopLeftRed", "TopLeftGreen", "TopLeftBlue"] : null) : t.inputs.Red || t.inputs.Green || t.inputs.Blue ? ["Red", "Green", "Blue"] : null;

const readRGB = (t: Tool, ins: [string, string, string]): RGBA => {
  const v = (k: string) => { const i = t.inputs[k]; return i && "value" in i && typeof i.value === "number" ? i.value : 0; };
  return { r: v(ins[0]), g: v(ins[1]), b: v(ins[2]), a: 1 };
};

/** Translate a kit drawing into a complete .comp: one group with published controls, MediaOut wired inside. */
export function toFusion(tree: VNode, o: ToFusionOpts): FusionResult {
  const f: Frame = { duration: o.duration, width: o.width, height: o.height };
  const name = o.name ?? "Broll";
  const fps = o.fps ?? 23.976;
  if (o.fps == null && hasPorts(tree)) throw new Error("toFusion: a drawing with recipe ports needs fps (their beat controls are frames)");
  // Recipe ports (M3): each builds its own layers, hub controls and published inputs.
  const portIds = new Set<string>(), portInfo: PortInfo[] = [], portCtl: Record<string, UserControl> = {}, portPub: Published[] = [];
  const tr = translate(tree, {
    frame: f,
    port: (spec, at, warn) => {
      if (!PORTS[spec.kind]) { warn(`unknown recipe port ${spec.kind} (drawn baked)`); return null; }
      const base = portId(((spec.o as { name?: string }) ?? {}).name ?? spec.kind);
      let id = base, k = 2;
      while (portIds.has(id)) id = `${base}${k++}`;
      portIds.add(id);
      const r = buildPort(spec.kind, spec.o, id, { f, fps, ox: at.ox, oy: at.oy, warn });
      Object.assign(portCtl, r.out.controls);
      portPub.push(...r.out.published);
      portInfo.push(r.info);
      return r.out.layers;
    },
  });
  const warnings = [...tr.warnings];
  if (o.fps == null) warnings.push("fps not given: assumed 23.976. Pass the target timeline's rate (life() times are seconds)");
  const hasLives = tr.layers.some((l) => l.kind === "open");
  const anchor = o.anchor ?? [(tr.bbox[0] + tr.bbox[2]) / 2, (tr.bbox[1] + tr.bbox[3]) / 2];
  const maxF = Math.max(240, o.duration);

  // ---- the root life (the group's own In/Out) ----
  const root: El = { life: rootLife({ motion: o.motion, duration: o.duration, fps, anchor, bbox: tr.bbox, hasLives }), items: [] };

  // ---- layers → element tree ----
  const lives: ResolvedLife[] = [root.life];
  const ids = new Set<string>([""]);
  const path: El[] = [root];
  for (const l of tr.layers) {
    if (l.kind === "open") {
      let id = luaId(l.life.name ?? `E${lives.length}`), k = 2;
      while (ids.has(id)) id = luaId(`${l.life.name ?? "E"}${k++}`);
      ids.add(id);
      const el: El = { life: resolveLife(l.life, id, fps, o.duration, l.bbox), items: [] };
      lives.push(el.life);
      path[path.length - 1].items.push(el);
      path.push(el);
    } else if (l.kind === "close") path.pop();
    else path[path.length - 1].items.push(l);
  }

  // ---- hub controls ----
  const ctl = background("Ctl", f);
  ctl.userControls = {
    InFrame: { name: "In Frame", default: root.life.inFrame, integer: true, max: maxF },
    OutFrame: { name: "Out Frame", default: root.life.outFrame, integer: true, max: maxF },
    Scale: { name: "Scale", default: 1, min: 0, max: 2 },
  };
  for (const lf of lives.slice(1)) {
    ctl.userControls[lf.inCtl] = { name: `${lf.label} In`, default: lf.inFrame, integer: true, max: maxF };
    ctl.userControls[lf.outCtl] = { name: `${lf.label} Out`, default: lf.outFrame, integer: true, max: maxF };
  }
  for (const [k, c] of Object.entries(portCtl)) {
    if (ctl.userControls[k]) warnings.push(`port control ${k} clashes with a life control (rename the port or the life)`);
    ctl.userControls[k] = c.integer ? { ...c, max: Math.max(c.max ?? 0, maxF) } : c;
  }

  // ---- movie layers (M6): one per movieLayer() mark; the first "item" source rides the timeline item ----
  const layerInfo: LayerInfo[] = [], outer: Tool[] = [], pubLayers: Published[] = [];
  let itemUsed = false;
  const buildLayer = (spec: Extract<Layer, { kind: "movie" }>["spec"]) => {
    let id = luaId(spec.name || "Layer"), k = 2;
    while (ids.has(id) || portIds.has(id)) id = luaId(`${spec.name || "Layer"}${k++}`);
    ids.add(id);
    let s = spec;
    if ((s.source ?? "item") === "item") {
      if (itemUsed) { warnings.push(`layer ${s.name}: only one layer can ride the timeline item; this one uses a Loader (absolute path, does not relink)`); s = { ...s, source: "loader" }; }
      itemUsed = true;
    }
    const b = layerTools(s, id, fps);
    if (b.info.source === "item" && (s.fileFrames ?? s.frames) < o.duration) warnings.push(`layer ${s.name}: the movie has ${s.fileFrames ?? s.frames} frames, the comp ${o.duration}: as the timeline item it must cover the shot (render-layer.mjs --frames ${o.duration})`);
    ctl.userControls![b.info.control] = { name: `${s.name} At`, default: b.info.at, integer: true, min: -maxF, max: maxF };
    outer.push(b.outer);
    layerInfo.push(b.info);
    pubLayers.push(
      { id: b.info.control, op: "Ctl", src: b.info.control, name: `${s.name} At`, default: b.info.at },
      { id: `${id}Position`, op: `${id}Xf`, src: "Center", name: `${s.name} Position` },
      { id: `${id}Scale`, op: `${id}Xf`, src: "Size", name: `${s.name} Scale`, default: 1 },
    );
    return b;
  };

  // ---- emit: each element = its stack → [Cut] → [Mo] → [Blur] → [Br] → Fade over the parent's stack ----
  const tools: Tool[] = [ctl];
  const emit = (el: El, under: string): string => {
    const p = el.life.id;
    let prev = "Ctl", run: Tool[] = [], nRun = 0, nM = 0;
    const over = (img: string, blend?: string) => { const mg = merge(`${p}Mrg${++nM}`, prev, img, { blend }); tools.push(mg); prev = mg.name; };
    const flush = () => {
      if (!run.length) return;
      nRun++;
      const sm = sMerge(`${p}sM${nRun}`, run.map((t) => t.name)), sr = sRender(`${p}sRen${nRun}`, f, sm.name);
      tools.push(...run, sm, sr);
      over(sr.name);
      run = [];
    };
    for (const it of el.items) {
      if (isEl(it)) { flush(); prev = emit(it, prev); continue; }
      if (it.kind === "shape") { run.push(it.tool); continue; }
      if (it.kind === "aux") { tools.push(it.tool); continue; }
      flush();
      if (it.kind === "movie") { const b = buildLayer(it.spec); tools.push(...b.inner); over(b.out, b.blend); continue; }
      if (it.kind === "text") { tools.push(it.tool); over(it.tool.name, it.blend); }
      else if (it.kind === "glow") { tools.push(...it.tools); over(it.out, it.blend); }
    }
    flush();
    const ex = lifeExprs(el.life, fps);
    warnings.push(...ex.warnings);
    let last = prev;
    if (p && o.domain != null && o.domain !== false && last !== "Ctl") {
      const [x0, y0, x1, y1] = el.life.bbox, d = o.domain;
      tools.push({ name: `${p}Dom`, type: "SetDomain", inputs: { Input: L(last), Mode: V(lua.fuid("Set")), Left: V((x0 - d) / 1920), Right: V((x1 + d) / 1920), Bottom: V(1 - (y1 + d) / 1080), Top: V(1 - (y0 - d) / 1080) } });
      last = `${p}Dom`;
    }
    if (ex.rectMask || ex.irisMask) {
      const mk: Tool = ex.rectMask
        ? { name: `${p}Msk`, type: "RectangleMask", inputs: { Center: X(ex.rectMask.center), Width: X(ex.rectMask.width), Height: X(ex.rectMask.height) } }
        : { name: `${p}Msk`, type: "EllipseMask", inputs: { Center: V(ex.irisMask!.center), Width: X(ex.irisMask!.size), Height: X(ex.irisMask!.size) } };
      Object.assign(mk.inputs, { MaskWidth: V(f.width ?? 3840), MaskHeight: V(f.height ?? 2160), UseFrameFormatSettings: V(1) });
      const cut = merge(`${p}Cut`, "Ctl", last);
      cut.inputs.EffectMask = L(mk.name, "Mask");
      tools.push(mk, cut);
      last = cut.name;
    }
    if (ex.center || ex.size || ex.xSize || ex.angle) {
      // Transform Center is a translation (0.5, 0.5 = as drawn); Pivot is only the scale/rotate origin (measured M1).
      const mo = transform(`${p}Mo`, last, { center: ex.center, pivot: center(el.life.origin[0], el.life.origin[1]), size: ex.size, angle: ex.angle });
      if (ex.xSize) Object.assign(mo.inputs, { UseSizeAndAspect: V(0), XSize: X(ex.xSize), YSize: X(ex.ySize!) });
      tools.push(mo);
      last = mo.name;
    }
    if (ex.blur) { tools.push({ name: `${p}Blur`, type: "Blur", inputs: { Input: L(last), XBlurSize: X(ex.blur) } }); last = `${p}Blur`; }
    if (ex.gain) { tools.push({ name: `${p}Br`, type: "BrightnessContrast", inputs: { Input: L(last), Gain: X(ex.gain) } }); last = `${p}Br`; }
    if (!p) {
      const xf = transform("Xf", last, { center: [0.5, 0.5], pivot: center(anchor[0], anchor[1]), size: "Ctl.Scale" });
      tools.push(xf);
      last = xf.name;
    }
    const fade = merge(`${p}Fade`, under, last, { blend: ex.blend });
    tools.push(fade);
    return fade.name;
  };
  emit(root, "Ctl");

  const pub: Published[] = [
    { id: "Position", op: "Xf", src: "Center", name: "Position" },
    { id: "Scale", op: "Ctl", src: "Scale", name: "Scale", default: 1 },
    { id: "InFrame", op: "Ctl", src: "InFrame", name: "In Frame", default: ctl.userControls.InFrame.default },
    { id: "OutFrame", op: "Ctl", src: "OutFrame", name: "Out Frame", default: ctl.userControls.OutFrame.default },
  ];
  for (const lf of lives.slice(1)) {
    pub.push(
      { id: lf.inCtl, op: "Ctl", src: lf.inCtl, name: `${lf.label} In`, default: lf.inFrame },
      { id: lf.outCtl, op: "Ctl", src: lf.outCtl, name: `${lf.label} Out`, default: lf.outFrame },
    );
  }
  pub.push(...portPub, ...pubLayers);

  if (o.publishText !== false) {
    tr.layers.filter((l): l is Extract<Layer, { kind: "text" }> => l.kind === "text" && l.pub !== false).forEach((l, i) => {
      pub.push({ id: `Text${i + 1}`, op: l.tool.name, src: "StyledText", name: o.textNames?.[i] ?? `Text ${i + 1}` });
    });
  }

  if (o.publishColors !== false) {
    const owners = new Map<string, { tool: Tool; ins: [string, string, string] }>();
    let n = 0;
    for (const t of tools) {
      if (t.name === "Ctl") continue;
      const ins = colorInputs(t);
      if (!ins) continue;
      // A colour that is already an expression or a link (a port's follower) is not a swatch.
      if (ins.some((k) => { const i = t.inputs[k]; return !i || !("value" in i); })) continue;
      const hex = hexOf(readRGB(t, ins));
      const own = owners.get(hex);
      if (!own) {
        owners.set(hex, { tool: t, ins });
        n++;
        const label = BRAND_NAMES[hex] ?? `Color ${n} ${hex}`;
        const c = parseColor(hex)!;
        pub.push(
          { id: `Color${n}R`, op: t.name, src: ins[0], name: label, colorGroup: n, default: c.r },
          { id: `Color${n}G`, op: t.name, src: ins[1], colorGroup: n, default: c.g },
          { id: `Color${n}B`, op: t.name, src: ins[2], colorGroup: n, default: c.b },
        );
      } else {
        // Follow the owner: change the swatch once, every element in that colour changes.
        ins.forEach((k, j) => (t.inputs[k] = X(`${own.tool.name}.${own.ins[j]}`)));
      }
    }
  }

  autoPos(tools);
  const group: Group = { name, tools, published: pub, output: "Fade" };
  outer.forEach((t, i) => (t.pos = [-220, 66 * i]));
  const lint = lintComp({ groups: [group], tools: outer, output: "Fade" });
  const comp = compText({ duration: o.duration, groups: [group], tools: outer, output: "Fade" });
  return { comp, group, warnings: [...new Set(warnings)], lint, bbox: tr.bbox, lives, ports: portInfo, layers: layerInfo, outer, fps };
}

/** The group's own life (toFusion's root). Shared with drawAt() so the JS reference uses the same defaults. */
export function rootLife(o: { motion?: Motion | false; duration: number; fps: number; anchor: [number, number]; bbox: [number, number, number, number]; hasLives: boolean }): ResolvedLife {
  const rootDef: Partial<Motion> = o.hasLives ? { enter: "none", idle: "still", exit: "fade" } : { enter: "rise", idle: "card", exit: "fade" };
  const m: Motion = o.motion === false ? { inFrame: 0, outFrame: o.duration, enter: "none", idle: "still", exit: "none" } : { ...rootDef, inFrame: 0, ...o.motion };
  if (o.motion !== false && m.outFrame == null && o.motion == null) m.outFrame = Math.max(0, o.duration - Math.ceil((m.exitDur ?? EXIT_DUR[m.exit ?? "fade"]) * o.fps));
  const r = resolveLife({ ...m, origin: o.anchor } as Partial<FuLife>, "", o.fps, o.duration, o.bbox, { inFrame: m.inFrame, outFrame: m.outFrame });
  r.label = "group";
  return r;
}

const hasPorts = (n: VNode): boolean => n.attrs["data-fu-port"] != null || n.kids.some((k) => typeof k !== "string" && hasPorts(k));

/**
 * Check a comp against the measured contract before it goes to Resolve (a bad comp fails silently there).
 * Returns a list of problems; empty = OK.
 */
export function lintComp(o: { groups?: Group[]; tools?: Tool[]; output: string }): string[] {
  const issues: string[] = [];
  const all: Tool[] = [...(o.groups ?? []).flatMap((g) => g.tools), ...(o.tools ?? [])];
  const names = new Set<string>();
  const byName = new Map<string, Tool>();
  for (const t of all) { if (names.has(t.name)) issues.push(`duplicate tool name ${t.name}`); names.add(t.name); byName.set(t.name, t); }
  const groupNames = new Set((o.groups ?? []).map((g) => g.name));
  for (const g of groupNames) if (names.has(g)) issues.push(`group ${g} has the same name as a tool`);
  if (groupNames.has(o.output)) issues.push(`MediaOut is wired to group ${o.output}; wire it to the group's inner output tool`);
  else if (!names.has(o.output)) issues.push(`MediaOut source ${o.output} does not exist`);
  const KEYWORDS = new Set(["string", "math", "time", "comp", "self", "tool", "os", "table"]);
  for (const t of all) {
    for (const k in t.inputs) {
      const i = t.inputs[k];
      if (!i) continue;
      if ("link" in i && !names.has(i.link.op)) issues.push(`${t.name}.${k} links to missing tool ${i.link.op}`);
      if ("expr" in i) {
        for (const m of i.expr.matchAll(/\b([A-Za-z_]\w*)\.([A-Za-z_][\w.]*)/g)) {
          if (KEYWORDS.has(m[1])) continue;
          const src = byName.get(m[1]);
          if (!src) { issues.push(`${t.name}.${k} expression reads missing tool ${m[1]}`); continue; }
          // A hub control that does not exist reads as nil: the Lua expression errors and the input keeps its default.
          const ctl = m[2].split(".")[0];
          if (src.userControls && !(ctl in src.userControls) && !(ctl in src.inputs)) issues.push(`${t.name}.${k} expression reads missing control ${m[1]}.${ctl}`);
        }
        if (i.expr.startsWith(":") && !/\breturn\b/.test(i.expr)) issues.push(`${t.name}.${k}: a Lua expression without return`);
        // "--" outside a string starts a Lua comment: the rest of the expression is lost (M3: `x-${-1}` → `x--1`).
        if (/--/.test(i.expr.replace(/"(?:[^"\\]|\\.)*"/g, '""'))) issues.push(`${t.name}.${k}: "--" in an expression (a Lua comment); wrap negative numbers in parentheses`);
      }
    }
    for (const [k, c] of Object.entries(t.userControls ?? {})) {
      if (Math.abs(c.default) > USER_CONTROL_LIMIT) issues.push(`${t.name}.${k}: user control default ${c.default} is outside the allowed range ±${USER_CONTROL_LIMIT}`);
    }
    if (t.type === "TextPlus") {
      const fv = t.inputs.Font, sv = t.inputs.Style;
      const font = fv && "value" in fv ? String(fv.value) : "", style = sv && "value" in sv ? String(sv.value) : "";
      if (!font) issues.push(`${t.name}: Text+ without a Font (write the font in the file)`);
      else if (!PROVEN_FONTS[font] || !PROVEN_FONTS[font].includes(style)) issues.push(`${t.name}: font "${font}" / "${style}" is not proven to render (an unknown font fails the whole render)`);
    }
    if (["Background", "TextPlus", "sRender", "RectangleMask", "EllipseMask"].includes(t.type)) {
      const u = t.inputs.UseFrameFormatSettings;
      if (!u || !("value" in u) || u.value !== 1) issues.push(`${t.name}: image tool without UseFrameFormatSettings = 1`);
    }
  }
  // M6: a Loader (or MediaIn) inside a group opens its clip but the render fails; Resolve binds ONE top-level MediaIn
  // to the timeline item's media.
  for (const g of o.groups ?? []) for (const t of g.tools) if (t.type === "Loader" || t.type === "MediaIn") issues.push(`${t.name}: a ${t.type} inside group ${g.name} fails the render (put it at the top level)`);
  const mediaIns = all.filter((t) => (t.type === "Loader" || t.type === "MediaIn") && (t.extra as { CustomData?: unknown } | undefined)?.CustomData);
  if (mediaIns.length > 1) issues.push(`${mediaIns.length} MediaIn tools: Resolve binds a top-level MediaIn to the item's own media, so only one can work`);
  for (const t of all) if (t.type === "Loader" && !(t.extra as { Clips?: unknown } | undefined)?.Clips) issues.push(`${t.name}: a Loader without a Clips block (set_input("Clip") gives a zero-length clip)`);
  for (const g of o.groups ?? []) {
    if (!names.has(g.output)) issues.push(`group ${g.name} output ${g.output} does not exist`);
    for (const p of g.published) {
      if (!names.has(p.op)) issues.push(`published ${p.id} points at missing tool ${p.op}`);
      if (names.has(p.id)) issues.push(`published input ${p.id} has the same name as a tool (expressions break)`);
    }
  }
  return issues;
}
