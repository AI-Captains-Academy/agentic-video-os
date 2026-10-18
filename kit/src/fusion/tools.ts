// fusion/tools.ts — Fusion tools as plain data, builders for the tools the kit needs, and the comp/group writer.
//
// Contract (docs/FUSION.md, measured in M0):
//   - Image tools (Background, Text+, sRender) get a full frame: UseFrameFormatSettings = 1.
//   - A Merge takes its size from its Background input, so every chain sits on a transparent full-frame Background.
//   - MediaOut is wired to a REAL tool, never to a group output.
//   - A tool must not share its name with a published input of its group.

import { lua, LuaTable, LuaVal, toLua } from "./setting";
import type { RGBA } from "./units";

export type In = { value: LuaVal } | { expr: string } | { link: { op: string; src: string } };
/** A fixed input value. */
export const V = (value: LuaVal): In => ({ value });
/** A simple expression (`sR.Width * 2`) or a Lua expression (`: return ...`). */
export const X = (expr: string): In => ({ expr });
/** A link to another tool's output. */
export const L = (op: string, src = "Output"): In => ({ link: { op, src } });

export type UserControl = {
  name: string; // Inspector label
  default: number;
  min?: number;
  max?: number;
  integer?: boolean;
  page?: string; // Inspector page ("Controls")
};

export type Tool = {
  name: string;
  type: string;
  inputs: Record<string, In | undefined>;
  userControls?: Record<string, UserControl>;
  /** Extra top-level fields (Loader Clips, ...). */
  extra?: LuaTable;
  pos?: [number, number];
};

/** A published group input (shows in the Inspector when the group is selected). */
export type Published = {
  id: string; // the group's input id (must not equal a tool name)
  op: string; // inner tool
  src: string; // inner tool input
  name?: string; // label (colours: only on the first of R/G/B)
  default?: number | string;
  colorGroup?: number; // the same number on R, G and B makes one colour swatch
  page?: string;
};

export type Group = {
  name: string;
  tools: Tool[];
  published: Published[];
  output: string; // the inner tool that is the group's output (and MediaOut's source)
  pos?: [number, number];
};

export type Frame = { width?: number; height?: number; duration: number };

// ---------- builders -----------------------------------------------------------------

const UHD = { width: 3840, height: 2160 };

/** Inputs that give an image tool a full frame that follows the timeline format. */
export function fullFrame(f: Frame): Record<string, In> {
  return {
    GlobalOut: V(f.duration - 1),
    Width: V(f.width ?? UHD.width),
    Height: V(f.height ?? UHD.height),
    UseFrameFormatSettings: V(1),
  };
}

const rgbIns = (c: RGBA | undefined, prefix = "", suffix = ""): Record<string, In> =>
  c ? { [`${prefix}Red${suffix}`]: V(c.r), [`${prefix}Green${suffix}`]: V(c.g), [`${prefix}Blue${suffix}`]: V(c.b) } : {};

/** Background: transparent by default. color sets TopLeft RGB, alpha its alpha. */
export function background(name: string, f: Frame, o: { color?: RGBA; alpha?: number; mask?: string } = {}): Tool {
  return {
    name, type: "Background",
    inputs: {
      ...fullFrame(f),
      ...rgbIns(o.color, "TopLeft"),
      TopLeftAlpha: V(o.alpha ?? (o.color ? o.color.a : 0)),
      EffectMask: o.mask ? L(o.mask, "Mask") : undefined,
    },
  };
}

export type ShapeStyle = {
  color: RGBA; // the RGB of the fill or stroke (alpha goes into opacity)
  opacity?: number; // 0..1 (colour alpha × opacity attributes)
  solid?: boolean; // false = outline only
  border?: number; // outline width, shape units
  cap?: number; // CapStyle
  join?: number; // JoinStyle
  writeLength?: number; // 0..1 how much of the outline is drawn (stroke draw-on)
  writePosition?: number;
};

const styleIns = (s: ShapeStyle): Record<string, In | undefined> => ({
  Solid: s.solid === false ? V(0) : undefined,
  BorderWidth: s.solid === false && s.border != null ? V(s.border) : undefined,
  CapStyle: s.cap != null ? V(s.cap) : undefined,
  JoinStyle: s.join != null ? V(s.join) : undefined,
  WriteLength: s.writeLength != null && s.writeLength < 1 ? V(s.writeLength) : undefined,
  WritePosition: s.writePosition ? V(s.writePosition) : undefined,
  ...rgbIns(s.color),
  Opacity: s.opacity != null && s.opacity < 1 ? V(s.opacity) : undefined,
});

/** sRectangle. tx, ty, w, h in shape units; corner 0..1; angle in degrees (counter-clockwise). */
export function sRectangle(name: string, g: { tx: number; ty: number; w: number; h: number; corner?: number; angle?: number }, s: ShapeStyle): Tool {
  return {
    name, type: "sRectangle",
    inputs: {
      ...styleIns(s),
      "Translate.X": g.tx ? V(g.tx) : undefined,
      "Translate.Y": g.ty ? V(g.ty) : undefined,
      Width: V(g.w),
      Height: V(g.h),
      CornerRadius: g.corner ? V(g.corner) : undefined,
      Angle: g.angle ? V(g.angle) : undefined,
    },
  };
}

/** sEllipse. Same units as sRectangle; w, h are the full diameters. */
export function sEllipse(name: string, g: { tx: number; ty: number; w: number; h: number; angle?: number }, s: ShapeStyle): Tool {
  return {
    name, type: "sEllipse",
    inputs: {
      ...styleIns(s),
      "Translate.X": g.tx ? V(g.tx) : undefined,
      "Translate.Y": g.ty ? V(g.ty) : undefined,
      Width: V(g.w),
      Height: V(g.h),
      Angle: g.angle ? V(g.angle) : undefined,
    },
  };
}

/** sPolygon from straight points (shape units). closed = false makes a polyline (draw it with solid: false). */
export function sPolygon(name: string, pts: [number, number][], closed: boolean, s: ShapeStyle): Tool {
  return {
    name, type: "sPolygon",
    inputs: {
      ...styleIns(s),
      Polyline: V(lua.typed("Polyline", {
        Closed: closed,
        Points: pts.map(([x, y]) => lua.typed("", { Linear: true, X: x, Y: y })),
      })),
    },
  };
}

/** sMerge: shapes in draw order (first = bottom). */
export function sMerge(name: string, inputs: string[]): Tool {
  const ins: Record<string, In> = {};
  inputs.forEach((op, i) => (ins[`Input${i + 1}`] = L(op)));
  return { name, type: "sMerge", inputs: ins };
}

/** sRender: shapes → one full-frame image. */
export const sRender = (name: string, f: Frame, input: string): Tool => ({ name, type: "sRender", inputs: { ...fullFrame(f), Input: L(input) } });

export type TextOpts = {
  text: string;
  font: string;
  style: string;
  size: number; // Text+ Size
  center: [number, number];
  color: RGBA;
  opacity?: number;
  hAnchor?: -1 | 0 | 1; // left / centre / right of the text at Center
  baseline?: boolean; // Center is the baseline of the first line (SVG text y)
  angle?: number; // degrees, counter-clockwise
  spacing?: number; // CharacterSpacing (1 = normal)
};

/** Text+ with one line of text. */
export function textPlus(name: string, f: Frame, o: TextOpts): Tool {
  const h = o.hAnchor ?? 0;
  return {
    name, type: "TextPlus",
    inputs: {
      ...fullFrame(f),
      Center: V(o.center),
      ...rgbIns(o.color, "", "1"),
      Opacity1: o.opacity != null && o.opacity < 1 ? V(o.opacity) : undefined,
      StyledText: V(o.text),
      Font: V(o.font),
      Style: V(o.style),
      Size: V(o.size),
      CharacterSpacing: o.spacing != null && Math.abs(o.spacing - 1) > 1e-4 ? V(o.spacing) : undefined,
      AngleZ: o.angle ? V(o.angle) : undefined,
      // Anchor the text box to Center: H Anchor −1 left / 0 centre / 1 right, justified the same way.
      HorizontalLeftCenterRight: V(h),
      HorizontalJustificationNew: V(h === -1 ? 0 : h === 1 ? 2 : 3),
      ...(o.baseline
        ? { VerticalTopCenterBottom: V(-1), VerticalJustificationNew: V(3), CenterOnBaseOfFirstLine: V(1) }
        : { VerticalJustificationNew: V(3) }),
    },
  };
}

/** Merge fg over bg. blend: a number or an expression string. */
export function merge(name: string, bg: string, fg: string, o: { blend?: number | string } = {}): Tool {
  return {
    name, type: "Merge",
    inputs: {
      Blend: o.blend == null ? undefined : typeof o.blend === "string" ? X(o.blend) : V(o.blend),
      Background: L(bg),
      Foreground: L(fg),
      PerformDepthMerge: V(0),
    },
  };
}

/** Transform: Pivot of the input goes to Center; Size scales about it. Each value may be an expression. */
export function transform(name: string, input: string, o: { center?: [number, number] | string; pivot?: [number, number]; size?: number | string; angle?: number | string } = {}): Tool {
  const n = (v: number | string | undefined, def: number) => (v == null || v === def ? undefined : typeof v === "string" ? X(v) : V(v));
  return {
    name, type: "Transform",
    inputs: {
      Center: o.center == null ? undefined : typeof o.center === "string" ? X(o.center) : V(o.center),
      Pivot: o.pivot ? V(o.pivot) : undefined,
      Size: n(o.size, 1),
      Angle: n(o.angle, 0),
      Input: L(input),
    },
  };
}

/**
 * Radial glow: colour × alpha at the centre → transparent at radius r (linear), like the kit's glowPool.
 * Background gradient stop colours are PREMULTIPLIED (measured M1: a straight colour with alpha 0 adds light everywhere).
 * Returns [gradient, transform]; the transform squashes the circle to ry/rx about the centre and turns it.
 * cx, cy, rx, ry in design px; angle in degrees counter-clockwise.
 */
export function radialGlow(name: string, f: Frame, o: { cx: number; cy: number; rx: number; ry: number; color: RGBA; alpha: number; angle?: number; stretch?: boolean }): [Tool, Tool] {
  const a = Math.max(0, Math.min(1, o.alpha)), c = (x: number, y: number): [number, number] => [x / 1920, 1 - y / 1080];
  // stretch (default): the gradient circle has the SHORT radius and the Transform only scales UP (XSize or YSize ≥ 1).
  // Squashing a big circle (Aspect < 1) pulled the image's own top / bottom edge into the frame: a hard horizontal
  // line where a large glow was cut (M4, the house glow field: rx 806, ry 594 → edges at y 102 and 898).
  if (o.stretch !== false && o.ry < o.rx) {
    const [grad, xf] = radialGlow(name, f, { ...o, rx: o.ry, stretch: false });
    Object.assign(xf.inputs, { UseSizeAndAspect: V(0), XSize: V(o.rx / o.ry), YSize: V(1) });
    return [grad, xf];
  }
  const grad: Tool = {
    name: name + "Grad", type: "Background",
    inputs: {
      ...fullFrame(f),
      Type: V(lua.fuid("Gradient")),
      GradientType: V(lua.fuid("Radial")),
      Start: V(c(o.cx, o.cy)),
      End: V(c(o.cx + o.rx, o.cy)),
      Gradient: V(lua.typed("Gradient", { Colors: { "[0]": [o.color.r * a, o.color.g * a, o.color.b * a, a], "[1]": [0, 0, 0, 0] } })),
    },
  };
  const xf = transform(name, grad.name, { pivot: c(o.cx, o.cy), angle: o.angle });
  if (Math.abs(o.ry / o.rx - 1) > 1e-4) xf.inputs.Aspect = V(o.ry / o.rx);
  return [grad, xf];
}

/** EllipseMask. center 0..1 (Text+ units); w, h fractions of image width; soft 0..1. */
export function ellipseMask(name: string, o: { center: [number, number]; w: number; h: number; soft?: number; angle?: number }): Tool {
  return {
    name, type: "EllipseMask",
    inputs: {
      Center: V(o.center),
      Width: V(o.w),
      Height: V(o.h),
      SoftEdge: o.soft ? V(o.soft) : undefined,
      Angle: o.angle ? V(o.angle) : undefined,
      MaskWidth: V(UHD.width), MaskHeight: V(UHD.height), UseFrameFormatSettings: V(1),
    },
  };
}

/** Loader for a movie with alpha (movie layers). trimIn/trimOut are source frames; the clip starts at comp frame `at`. */
export function loader(name: string, o: { file: string; trimIn: number; trimOut: number; at?: number }): Tool {
  const at = o.at ?? 0, n = o.trimOut - o.trimIn;
  return {
    name, type: "Loader", inputs: {},
    extra: {
      Clips: [lua.typed("Clip", {
        ID: "Clip1", Filename: o.file, FormatID: "QuickTimeMovies", StartFrame: -1, LengthSetManually: true,
        TrimIn: o.trimIn, TrimOut: o.trimOut, ExtendFirst: 0, ExtendLast: 0, Loop: 0, AspectMode: 0, Depth: 0, TimeCode: 0,
        GlobalStart: at, GlobalEnd: at + n,
      })],
    },
  };
}

// ---------- writer -------------------------------------------------------------------

function inputLua(i: In): LuaVal {
  if ("value" in i) return lua.typed("Input", { Value: i.value });
  if ("expr" in i) return lua.typed("Input", { Expression: i.expr });
  return lua.typed("Input", { SourceOp: i.link.op, Source: i.link.src });
}

/** The allowed range written on every user control (Fusion's own default is ±1e6). */
export const USER_CONTROL_LIMIT = 1e12;

function userControlLua(c: UserControl): LuaTable {
  return {
    ICS_ControlPage: c.page ?? "Controls",
    INP_Integer: c.integer ?? false,
    INPID_InputControl: "ScrewControl",
    LINKID_DataType: "Number",
    INP_MinScale: c.min ?? 0,
    INP_Default: c.default,
    INP_MaxScale: c.max ?? 240,
    // Without these Fusion clamps the value to ±1e6 (M3: a counter "To" of 1,284,000 read back as 1,000,000).
    INP_MinAllowed: -USER_CONTROL_LIMIT,
    INP_MaxAllowed: USER_CONTROL_LIMIT,
    LINKS_Name: c.name,
  };
}

function toolLua(t: Tool): LuaVal {
  const ins: LuaTable = {};
  for (const k in t.inputs) { const i = t.inputs[k]; if (i) ins[k] = inputLua(i); }
  // A user control needs its current value as an input too.
  if (t.userControls) for (const k in t.userControls) if (!ins[k]) ins[k] = lua.typed("Input", { Value: t.userControls[k].default });
  const b: LuaTable = { CtrlWShown: false, Inputs: ins };
  if (t.extra) Object.assign(b, t.extra);
  if (t.pos) b.ViewInfo = lua.typed("OperatorInfo", { Pos: t.pos });
  if (t.userControls) {
    const u: LuaTable = {};
    for (const k in t.userControls) u[k] = userControlLua(t.userControls[k]);
    b.UserControls = lua.ordered(u);
  }
  return lua.typed(t.type, b);
}

function groupLua(gr: Group): LuaVal {
  const ins: LuaTable = {};
  for (const p of gr.published) {
    ins[p.id] = lua.typed("InstanceInput", {
      SourceOp: p.op, Source: p.src, Name: p.name, Page: p.page,
      ControlGroup: p.colorGroup, Default: p.default,
    });
  }
  const tools: LuaTable = {};
  for (const t of gr.tools) tools[t.name] = toolLua(t);
  return lua.typed("GroupOperator", {
    CtrlWZoom: false,
    Inputs: lua.ordered(ins),
    Outputs: { MainOutput1: lua.typed("InstanceOutput", { SourceOp: gr.output, Source: "Output" }) },
    ViewInfo: lua.typed("GroupInfo", { Pos: gr.pos ?? [0, 0] }),
    Tools: lua.ordered(tools),
  });
}

/** Lay tools out left → right so the Fusion page node graph is readable. */
export function autoPos(tools: Tool[], step = 110): void {
  tools.forEach((t, i) => { if (!t.pos) t.pos = [i * step, t.type.startsWith("s") && t.type !== "sRender" ? -66 : 0]; });
}

/** A whole .comp file: groups and loose tools, MediaOut wired to `output` (a real inner tool). */
export function compText(o: { duration: number; groups?: Group[]; tools?: Tool[]; output: string }): string {
  const tools: LuaTable = {};
  for (const gr of o.groups ?? []) tools[gr.name] = groupLua(gr);
  for (const t of o.tools ?? []) tools[t.name] = toolLua(t);
  tools.MediaOut1 = lua.typed("MediaOut", { Inputs: { Index: lua.typed("Input", { Value: "0" }), Input: lua.typed("Input", { SourceOp: o.output, Source: "Output" }) } });
  const last = o.duration - 1;
  return "Composition " + toLua({
    CurrentTime: 0,
    RenderRange: [0, last],
    GlobalRange: [0, last],
    Tools: lua.ordered(tools),
  }) + "\n";
}
