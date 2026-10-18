// recipes/text.ts — the per-word caption rise ("RiseWords") for HTML / HyperFrames, plus the pure looks behind it.
// Remotion has the React twin: remotion/src/kit/react.tsx RiseWords. Same numbers: 70 ms apart,
// rise 26 px, the whole line floats (strength 0.6), an accent word's glow fades in 0.3–0.9 s after the line starts.

import { C, FONT } from "../brand";
import { rgba, seg } from "../core";
import { apply, enter, idle, merge, Look } from "../motion";

export type RiseWord = string | { w: string; color?: string; glow?: boolean };

/** Per-word looks for a caption: word i rises at t0 + i × step (or starts[i]). n, t, t0 | starts[], step, dist. */
export function riseWordLooks(n: number, t: number, t0: number | number[], step = 0.07, dist = 26): Look[] {
  return Array.from({ length: n }, (_, i) => enter("rise", t, Array.isArray(t0) ? t0[i] : t0 + i * step, { dist }));
}

/** Glow opacity of an accent word (0..1): fades in 0.3–0.9 s after the word starts. t, wordStart, k (max). */
export const riseGlowK = (t: number, wordStart: number, k = 1): number => seg(t, wordStart + 0.3, wordStart + 0.9) * k;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML for a RiseWords caption: <span class="w"> per word, accent glow span inside. Put it in a positioned div, then call riseWordsApply. */
export function riseWordsHTML(words: RiseWord[], o: { glowColor?: string; br?: number[] } = {}): string {
  return words.map((raw, i) => {
    const w = typeof raw === "string" ? { w: raw } : raw, col = w.color ?? C.text, gcol = rgba(o.glowColor ?? w.color ?? C.accent2, 0.16);
    const glow = w.glow ? `<span class="glow" style="position:absolute;left:-30%;top:-40%;width:160%;height:180%;border-radius:50%;z-index:-1;opacity:0;background:radial-gradient(closest-side, ${gcol}, transparent)"></span>` : "";
    const sep = i < words.length - 1 ? (o.br?.includes(i) ? "<br>" : " ") : "";
    return `<span class="w" style="display:inline-block;position:relative;isolation:isolate;color:${col}">${glow}${esc(w.w)}</span>${sep}`;
  }).join("");
}

/** Inline style for a RiseWords caption line (Inter 600, tight tracking). size px. */
export const riseWordsStyle = (size = 64): string => `font-family:${FONT.sans};font-weight:600;font-size:${size}px;letter-spacing:-0.025em;white-space:nowrap;color:${C.text}`;

/** Apply the rise to a caption element made by riseWordsHTML (or any el with .w spans). el, t, t0 | starts[], { step, dist, seed, glowK, look }. */
export function riseWordsApply(el: Element | null | undefined, t: number, t0: number | number[], o: { step?: number; dist?: number; seed?: number; glowK?: number; look?: Look } = {}): void {
  if (!el) return;
  const step = o.step ?? 0.07, dist = o.dist ?? 26;
  apply(el, merge(idle("float", t, o.seed ?? 31, 0.6), o.look ?? {}));
  const ws = el.querySelectorAll(".w");
  ws.forEach((w, i) => {
    const s = Array.isArray(t0) ? t0[i] : t0 + i * step;
    apply(w, enter("rise", t, s, { dist }));
    const gl = w.querySelector(".glow") as HTMLElement | null;
    if (gl) gl.style.opacity = String(Math.round(riseGlowK(t, Array.isArray(t0) ? t0[0] : t0, o.glowK ?? 1) * 100) / 100);
  });
}
