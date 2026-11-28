// Upgrade.tsx — wrap an EXISTING composition to give it the house motion + sound layer
// without rewriting it. Used by the "*-v2" retrofits in src/retrofit/.
//
//   <Upgrade sheet={SHEET} intro="iris" camera={{ push: 0.025 }} focus="50% 45%" ambient>
//     <OldComp />
//   </Upgrade>
//
// What it adds (all pure functions of the frame):
//   - intro: a reveal over the first ~0.9 s ("glow" by default, "iris", "caret" sweep, "rise" or "none"). Vary it per comp.
//   - camera: slow push-in + organic drift on the whole picture, so nothing is ever frozen
//   - breathe: a 0.6 % scale breath + tiny drift when the old comp holds still
//   - ambient: drifting dust + grid nodes behind (only shows where the old comp is see-through)
//   - outro: a dip or caret sweep in the last ~0.6 s
//   - preview audio from the beat sheet (the deliverable mix still comes from mix.mjs)
// Camera rules (render-review): push ≤ 3 %, so edge furniture keeps its margins.

import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { BK, SfxTrack, Svg, useT, type Manifest } from "./react";
import manifest from "../../../sound/library/manifest.json";

export type IntroKind = "caret" | "iris" | "glow" | "rise" | "none";
export type OutroKind = "dip" | "caret" | "none";

export const Upgrade: React.FC<{
  sheet: BK.BeatSheet;
  children: React.ReactNode;
  intro?: IntroKind;
  introAt?: number; // seconds
  outro?: OutroKind;
  camera?: { push?: number; drift?: number; seed?: number } | false;
  focus?: string; // transform-origin for the camera, e.g. "50% 45%"
  breathe?: boolean;
  ambient?: "behind" | "over" | false; // "over" = screen-blended dust above an opaque old comp
  audio?: boolean;
  overlay?: React.ReactNode; // drawn above the old comp, below the intro/outro seams (design grid, 1920 wide)
  grid?: { w: number; h: number }; // design grid of the overlay (default 1920x1080)
}> = ({ sheet, children, intro = "glow", introAt = 0, outro = "dip", camera = {}, focus = "50% 50%", breathe = true, ambient = false, audio = true, overlay, grid }) => {
  const t = useT();
  const { width } = useVideoConfig();
  const dw = grid?.w ?? 1920, dh = grid?.h ?? 1080, s = width / dw;
  const dur = sheet.duration;

  // ---- camera + breath on the whole old comp ----
  const cam = camera === false ? {} : BK.camera(t, { dur, push: camera.push ?? 0.025, drift: camera.drift ?? 1, seed: camera.seed ?? 5 });
  const br = breathe ? BK.idle("breathe", t, 3, 0.75) : {};
  // ---- intro ----
  const ip = BK.seg(t, introAt, introAt + 0.85);
  let introLook: BK.Look = {}, introOverlay: BK.VNode | null | undefined = null;
  if (intro === "caret") { const seam = BK.caretWipe(ip, 1); introLook = seam.in; introOverlay = seam.overlay; }
  else if (intro === "iris") introLook = BK.enterAt("iris", BK.seg(t, introAt, introAt + 0.9));
  else if (intro === "glow") { const k = BK.houseOut(ip); introLook = { opacity: BK.easeOut(ip), scale: BK.lerp(1.05, 1, k), blur: (1 - k) * 18 }; }
  else if (intro === "rise") { const k = BK.houseOut(ip); introLook = { opacity: BK.easeOut(ip), y: (1 - k) * 40 }; }
  // ---- outro ----
  let outroLook: BK.Look = {}, outroOverlay: BK.VNode | null | undefined = null;
  const op = BK.seg(t, dur - 0.6, dur);
  if (outro === "dip") outroLook = { opacity: 1 - BK.easeIn(op) };
  else if (outro === "caret") { const seam = BK.caretWipe(op, 1); outroLook = seam.out; outroOverlay = seam.overlay; }

  const inner = BK.css(BK.merge(cam, br));
  const wrap = BK.css(BK.merge(introLook, outroLook));
  return (
    <AbsoluteFill style={{ background: BK.C.bg, overflow: "hidden" }}>
      {ambient === "behind" ? (
        <div style={{ position: "absolute", left: 0, top: 0, width: dw, height: dh, transform: `scale(${s})`, transformOrigin: "0 0" }}>
          <Svg w={dw} h={dh} nodes={[BK.dustField(t, { w: dw, h: dh, seed: 4 }), BK.gridField(t, { w: dw, h: dh, seed: 6, strength: 0.5 })]} />
        </div>
      ) : null}
      <AbsoluteFill style={{ opacity: wrap.opacity, transform: wrap.transform === "none" ? undefined : wrap.transform, filter: wrap.filter === "none" ? undefined : wrap.filter, clipPath: wrap.clipPath === "none" ? undefined : wrap.clipPath }}>
        <AbsoluteFill style={{ transform: inner.transform === "none" ? undefined : inner.transform, transformOrigin: focus }}>
          {children}
          {ambient === "over" ? (
            <div style={{ position: "absolute", left: 0, top: 0, width: dw, height: dh, transform: `scale(${s})`, transformOrigin: "0 0", mixBlendMode: "screen", pointerEvents: "none" }}>
              <Svg w={dw} h={dh} nodes={[BK.dustField(t, { w: dw, h: dh, seed: 4, strength: 0.8 })]} />
            </div>
          ) : null}
          {overlay ? (
            <div style={{ position: "absolute", left: 0, top: 0, width: dw, height: dh, transform: `scale(${s})`, transformOrigin: "0 0" }}>{overlay}</div>
          ) : null}
        </AbsoluteFill>
      </AbsoluteFill>
      {(introOverlay || outroOverlay) ? (
        <div style={{ position: "absolute", left: 0, top: 0, width: dw, height: dh, transform: `scale(${s})`, transformOrigin: "0 0" }}>
          <Svg w={dw} h={dh} nodes={[introOverlay, outroOverlay]} />
        </div>
      ) : null}
      <SfxTrack sheet={sheet} manifest={manifest as Manifest} enabled={audio} />
    </AbsoluteFill>
  );
};

/** Helper: frames → seconds for comps whose timelines are in frames. */
export const fs = (f: number, fps = 30): number => +(f / fps).toFixed(3);
