// fusion/layer.ts — baked movie layers (e.g. a pre-rendered character) inside a shot comp. Contract: docs/FUSION.md "Movie Layers".
//
//   movieLayer({ name: "Mascot", file, frames: 168, at: 7.5, pivot: [214, 640], source: "item" })
//
// returns an EMPTY SVG <g data-fu-layer> (it draws nothing in HyperFrames / Remotion / the JS reference). toFusion turns
// it into, in draw order where it sits:
//   <Id>Ts   TimeStretcher  SourceTime = clamp(time − Ctl.<Id>At, 0, frames − 1)   (layer frame k on comp frame At + k)
//   <Id>Xf   Transform      Center = "<Name> Position" (0.5, 0.5 = as rendered), Size = "<Name> Scale", Pivot = pivot
//   merge    Blend = 1 while At ≤ time ≤ At + frames − 1, else 0
// The image comes from a TOP-LEVEL tool (measured M6: a Loader inside a group opens but fails the render):
//   source "item"   MediaIn1 = the timeline item's own media (Resolve binds a top-level MediaIn to the item's clip).
//                   The movie IS the item: it relinks with the Media Pool. Its length must cover the shot. One per comp.
//   source "loader" <Id>Ld Loader with an absolute path (does not relink; for a second layer in one shot).

import { lua } from "./setting";
import { Tool, V, X, L, loader } from "./tools";
import { h, VNode } from "../vnode";

export type MovieLayer = {
  name: string; // Inspector label and tool id base (e.g. "Mascot")
  file: string; // absolute path of the movie (ProRes 4444, 3840x2160, 24000/1001, Rec.709 tagged)
  frames: number; // content frames (layer frame 0 .. frames − 1)
  fileFrames?: number; // the movie's length (≥ frames; padded with transparent frames)
  at: number; // seconds: the comp time of layer frame 0 (snapped to a frame)
  pivot?: [number, number]; // design px: the Scale origin (the layer's anchor point)
  source?: "item" | "loader";
  cues?: { id: string; t: number; sfx?: string; sting?: string; gain?: number; pan?: number; note?: string }[]; // layer time
  sheet?: string; // the layer clip's beats.json (for the report)
};

/** A movie layer mark: an empty group that toFusion builds (see the file header). */
export function movieLayer(o: MovieLayer): VNode {
  return h("g", { "data-fu-layer": JSON.stringify(o) });
}

export type LayerInfo = { id: string; name: string; control: string; at: number; frames: number; fileFrames?: number; file: string; source: "item" | "loader"; tool: string; cues: NonNullable<MovieLayer["cues"]>; sheet?: string; pivot: [number, number] };

/** Fusion tools for one layer: the outer source tool (top level) and the inner chain (in the group). */
export function layerTools(o: MovieLayer, id: string, fps: number): { outer: Tool; inner: Tool[]; out: string; blend: string; info: LayerInfo } {
  const n = o.frames, at = Math.round(o.at * fps), src = o.source ?? "item";
  const pivot = o.pivot ?? [960, 540];
  let outer: Tool;
  if (src === "item") {
    const len = o.fileFrames ?? n;
    // Resolve's own MediaIn, as it exports one (a Loader with MediaProps). On import Resolve binds it to the item's media.
    outer = {
      name: "MediaIn1", type: "Loader",
      inputs: { GlobalOut: V(len - 1), ClipTimeEnd: V(len - 1), Layer: V("0"), "Gamut.SLogVersion": V(lua.fuid("SLog2")) },
      extra: {
        ExtentSet: true,
        CustomData: { MediaProps: { MEDIA_FORMAT_TYPE: "QuickTime", MEDIA_WIDTH: 3840, MEDIA_HEIGHT: 2160, MEDIA_IS_SOURCE_RES: true, MEDIA_MARK_IN: 0, MEDIA_MARK_OUT: len - 1, MEDIA_NAME: o.file.split("/").pop()!, MEDIA_NUM_FRAMES: len, MEDIA_NUM_LAYERS: 1, MEDIA_PAR: 1, MEDIA_PATH: o.file, MEDIA_SRC_FRAME_RATE: fps, MEDIA_START_FRAME: 0 } },
        Clips: [lua.typed("Clip", { ID: "Clip1", Multiframe: true, Filename: o.file, Length: len, LengthSetManually: true, GlobalEnd: len - 1, TrimOut: len - 1 })],
      },
    };
  } else {
    outer = loader(`${id}Ld`, { file: o.file, trimIn: 0, trimOut: (o.fileFrames ?? n) - 1 });
  }
  const ts: Tool = { name: `${id}Ts`, type: "TimeStretcher", inputs: { Input: L(outer.name), SourceTime: X(`: return math.max(0, math.min(${n - 1}, time - Ctl.${id}At))`), InterpolateBetweenFrames: V(0) } };
  const xf: Tool = { name: `${id}Xf`, type: "Transform", inputs: { Input: L(ts.name), Center: V([0.5, 0.5]), Pivot: V([pivot[0] / 1920, 1 - pivot[1] / 1080]) } };
  const blend = `: return (time >= Ctl.${id}At and time <= Ctl.${id}At + ${n - 1}) and 1 or 0`;
  return { outer, inner: [ts, xf], out: xf.name, blend, info: { id, name: o.name, control: `${id}At`, at, frames: n, fileFrames: o.fileFrames, file: o.file, source: src, tool: outer.name, cues: o.cues ?? [], sheet: o.sheet, pivot } };
}

/** JS twin of the layer expressions: the layer frame shown on comp frame f (null = hidden). */
export function layerFrameAt(f: number, at: number, frames: number): number | null {
  return f >= at && f <= at + frames - 1 ? Math.max(0, Math.min(frames - 1, f - at)) : null;
}
