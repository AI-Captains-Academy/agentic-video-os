// Example.tsx — the reference composition for the template. It exercises the whole pipeline:
// kit background, SplitText reveal, Typed label, a counter, a slidePush seam via BK.seamAt, and a beat sheet
// with three cues. Render + mix + sync-check it with:
//   node ../tools/broll.mjs remotion Example src/example.beats.json --scale=0.5
// (from the workspace root). The cues reference "whoosh-swipe", the one sound seeded in
// sound/library — source more with .claude/skills/sound-sourcing before writing your own sheets.

import React from "react";
import { useBrandFonts } from "./load-fonts";
import { BK, DesignStage, HouseBg, Look, SplitText, Svg, Typed, useT } from "./kit/react";
import SHEET from "./example.beats.json";
import type { BeatSheet } from "../../kit/src";

const B = BK.beats(SHEET as BeatSheet);

export const EXAMPLE_FPS = 30;
export const EXAMPLE_FRAMES = 8 * EXAMPLE_FPS;

export const Example: React.FC = () => {
  useBrandFonts();
  const t = useT();
  // Any seam kind works here; vary them across a clip (BK.seamPlan). See docs/MOTION-LANGUAGE.md, Law 4.
  const seam = BK.seamAt("slidePush", BK.seg(t, B("seam"), B("seam") + BK.SEAM_DUR.slidePush));
  const count = Math.round(BK.countTo(t, B("title-in") + 0.6, 1.4, 0, 128));

  return (
    <DesignStage camera={BK.camera(t, { dur: SHEET.duration })} background={<HouseBg t={t} />}>
      {/* Scene 1: title + typed label + counter */}
      <Look look={BK.merge(BK.life(t, { at: B("title-in"), enter: "rise", idle: "float", seed: 1 }), seam.out)}>
        <div style={{ position: "absolute", left: 140, top: 320 }}>
          <SplitText text="Your idea, in motion." t={t} t0={B("title-in")} kind="rise" step={0.07}
            style={{ fontFamily: BK.FONT.sans, fontSize: BK.VTYPE.display, fontWeight: 600, color: BK.C.text }} />
          <div style={{ marginTop: 28 }}>
            <Typed text="$ make something worth watching" t={t} t0={B("title-in") + 0.5} cps={24}
              style={{ fontSize: BK.VTYPE.label, color: BK.C.accent2 }} />
          </div>
          <div style={{ marginTop: 56, fontFamily: BK.FONT.mono, fontSize: BK.VTYPE.h2, color: BK.C.accent }}>
            {count} frames of kit motion
          </div>
        </div>
      </Look>
      {/* Scene 2: a card that pops after the seam */}
      <Look look={BK.merge(BK.life(t, { at: B("card-in"), enter: "pop", idle: "card", seed: 2 }), seam.in)}>
        <div style={{
          position: "absolute", right: 180, top: 380, width: 520, padding: 36,
          background: BK.C.bgRaised, border: `1px solid ${BK.C.border}`, borderRadius: 16,
          fontFamily: BK.FONT.sans, fontSize: BK.VTYPE.body, color: BK.C.text,
        }}>
          One beat sheet drives the picture and the sound. The mixer lands each sound on its frame.
          <div style={{ marginTop: 16, fontFamily: BK.FONT.mono, fontSize: BK.VTYPE.label, color: BK.C.muted }}>
            docs/SOUND-DESIGN.md
          </div>
        </div>
      </Look>
      <Svg nodes={[seam.overlay]} />
    </DesignStage>
  );
};
