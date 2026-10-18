// React adapters for the shared kit (../../../kit/src). The kit holds all the motion math and
// drawing; these components only translate kit output into React elements.
//
//   import { useT, Svg, Look, DesignStage, HouseBg, Typed, SplitText, SfxTrack } from "./kit/react";
//
// Time: the kit works in SECONDS. useT() gives the current time (frame / fps).
// Grid: author at 1920x1080 inside <DesignStage>; it scales to the composition size.

import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as BK from "../../../kit/src";
import type { VNode, Look as LookT, BeatSheet } from "../../../kit/src";

export { BK };

/** Current time in seconds. */
export function useT(): number {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
}

/** Kit VNode → React element. Attribute names are mapped to React camelCase. */
export function toReact(n: VNode | string, key?: React.Key): React.ReactNode {
  if (typeof n === "string") return n;
  const props: Record<string, unknown> = { key };
  for (const k in n.attrs) {
    const v = n.attrs[k];
    if (v == null || v === false) continue;
    props[BK.REACT_ATTR[k] ?? k] = v;
  }
  return React.createElement(n.tag, props, ...n.kids.map((c, i) => toReact(c, i)));
}

/** An absolutely-positioned SVG layer at the design grid, holding kit VNodes. */
export const Svg: React.FC<{ nodes: (VNode | null | undefined | false)[]; w?: number; h?: number; style?: React.CSSProperties }> = ({ nodes, w = 1920, h = 1080, style }) => (
  <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", ...style }}>
    {nodes.filter(Boolean).map((n, i) => toReact(n as VNode, i))}
  </svg>
);

/** A div whose transform/opacity/filter come from a kit Look. transformOrigin defaults to center. */
export const Look: React.FC<{ look: LookT; style?: React.CSSProperties; origin?: string; children?: React.ReactNode; className?: string }> = ({ look, style, origin, children, className }) => {
  const c = BK.css(look);
  return (
    <div className={className} style={{ ...style, opacity: c.opacity * (style?.opacity != null ? Number(style.opacity) : 1), transform: c.transform === "none" ? style?.transform : `${style?.transform ?? ""} ${c.transform}`.trim(), filter: c.filter === "none" ? style?.filter : c.filter, clipPath: c.clipPath === "none" ? style?.clipPath : c.clipPath, transformOrigin: origin ?? style?.transformOrigin ?? "50% 50%" }}>
      {children}
    </div>
  );
};

/**
 * Author at the 1920x1080 design grid; this scales to the composition size (e.g. 3840x2160).
 * Pass `camera` to give the whole scene slow life (push-in + drift). Origin = focus point.
 */
export const DesignStage: React.FC<{ children: React.ReactNode; camera?: LookT; origin?: string; bg?: string; dw?: number; dh?: number; background?: React.ReactNode }> = ({ children, camera, origin = "50% 50%", bg, dw = 1920, dh = 1080, background }) => {
  const { width } = useVideoConfig();
  const s = width / dw;
  const cam = camera ? BK.css(camera) : null;
  return (
    <AbsoluteFill style={{ background: bg ?? BK.C.bg, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: dw, height: dh, transform: `scale(${s})`, transformOrigin: "0 0" }}>
        {background /* outside the camera: backgrounds don't ride the push-in */}
        <div style={{ position: "absolute", inset: 0, transform: cam?.transform === "none" ? undefined : cam?.transform, filter: cam?.filter === "none" ? undefined : cam?.filter, transformOrigin: origin }}>
          {children}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Animated house background (glow field + grid + dust + vignette). */
export const HouseBg: React.FC<{ t: number; grid?: boolean; dust?: boolean; glow?: boolean; seed?: number; strength?: number }> = (p) => (
  <Svg nodes={[BK.houseBg(p.t, p)]} />
);

/** Mono label that types itself on (with block cursor). */
export const Typed: React.FC<{ text: string; t: number; t0: number; cps?: number; style?: React.CSSProperties; cursor?: boolean; seed?: number }> = ({ text, t, t0, cps = 32, style, cursor = true, seed }) => {
  const r = BK.typed(text, t, t0, cps, { seed });
  return (
    <span style={{ fontFamily: BK.FONT.mono, whiteSpace: "pre", ...style }}>
      {r.shown}
      {cursor && t >= t0 - 0.4 ? <span style={{ display: "inline-block", width: "0.55em", height: "1.05em", marginLeft: 2, verticalAlign: "-0.15em", background: BK.C.accent2, opacity: r.cursorOn ? 1 : 0 }} /> : null}
    </span>
  );
};

/** Words that rise in one by one (staggered reveal). Inline-block spans keep layout stable. */
export const SplitText: React.FC<{ text: string; t: number; t0: number; by?: "word" | "char"; step?: number; kind?: BK.EnterKind; style?: React.CSSProperties; dist?: number }> = ({ text, t, t0, by, step, kind, style, dist }) => (
  <span style={style}>
    {BK.splitLooks(text, t, t0, { by, step, kind, dist }).map((p, i) => {
      if (/^\s+$/.test(p.s)) return <span key={i}>{p.s}</span>;
      const c = BK.css(p.look);
      return <span key={i} style={{ display: "inline-block", opacity: c.opacity, transform: c.transform === "none" ? undefined : c.transform, filter: c.filter === "none" ? undefined : c.filter }}>{p.s}</span>;
    })}
  </span>
);

/** A one-line caption whose words rise in one by one (70 ms apart). Accent words can glow.
 *  Twin of the kit's HyperFrames pair: BK.riseWordsHTML(words) + BK.riseWordsApply(el, t, t0). */
export type Word = string | { w: string; color?: string; glow?: boolean };
export const RiseWords: React.FC<{
  words: Word[];
  t: number;
  t0: number;
  style?: React.CSSProperties;
  step?: number;
  dist?: number;
  seed?: number;
}> = ({ words, t, t0, style, step = 0.07, dist = 26, seed = 31 }) => (
  <div style={{ fontFamily: BK.FONT.sans, fontWeight: 600, letterSpacing: "-0.025em", color: BK.C.text, ...style }}>
    <Look look={BK.idle("float", t, seed, 0.6)}>
      {words.map((raw, i) => {
        const w = typeof raw === "string" ? { w: raw } : raw;
        const c = BK.css(BK.enter("rise", t, t0 + i * step, { dist }));
        return (
          <React.Fragment key={i}>
            <span style={{ display: "inline-block", position: "relative", opacity: c.opacity, transform: c.transform === "none" ? undefined : c.transform, filter: c.filter === "none" ? undefined : c.filter, color: w.color ?? BK.C.text }}>
              {w.glow ? (
                <span style={{ position: "absolute", left: "-30%", top: "-40%", width: "160%", height: "180%", borderRadius: "50%", zIndex: -1,
                  background: `radial-gradient(closest-side, ${BK.rgba(w.color ?? BK.C.accent2, 0.16 * BK.seg(t, t0 + 0.3, t0 + 0.9))}, transparent)` }} />
              ) : null}
              {w.w}
            </span>
            {i < words.length - 1 ? " " : null}
          </React.Fragment>
        );
      })}
    </Look>
  </div>
);

/**
 * PREVIEW audio for a beat sheet: places each cue's SFX/sting in the Studio timeline so you can
 * hear sync while editing. The DELIVERABLE mix comes from `node sound/scripts/mix.mjs` (sample-
 * accurate, hit-point aligned, loudness-normalized) — render video silent, then mux.
 * Library files are served from public/sfx → ../../sound/library (symlink).
 */
export type Manifest = { sounds: Record<string, { file: string; hit?: number; gain?: number }>; variants?: Record<string, string[]> };
export const SfxTrack: React.FC<{ sheet: BeatSheet; manifest?: Manifest; enabled?: boolean }> = ({ sheet, manifest: man, enabled = true }) => {
  const { fps } = useVideoConfig();
  if (!enabled || !man) return null;
  const manifest = man.sounds;
  return (
    <>
      {BK.resolveCues(sheet.cues, man.variants).flatMap((c) => {
        const id = c.sfx ?? c.sting;
        const m = id ? manifest[id] : undefined;
        if (!m) return [];
        const start = Math.max(0, Math.round((c.t - (m.hit ?? 0)) * fps));
        const vol = Math.pow(10, ((c.gain ?? 0) + (m.gain ?? 0)) / 20);
        return [
          <Sequence key={c.id + (c.sfx ? "s" : "m")} from={start} layout="none">
            <Audio src={staticFile(`sfx/${m.file}`)} volume={Math.min(1, vol)} playbackRate={c.rate ?? 1} />
          </Sequence>,
        ];
      })}
    </>
  );
};
