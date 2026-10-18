// fusion/units.ts — design px (the 1920×1080 kit grid) → Fusion units. Measured in M0 (docs/FUSION.md "Units").
//
// Shapes (sRectangle, sEllipse, sPolygon): fractions of image WIDTH on both axes, origin at the frame centre, y up.
// Text+ / Transform Center: 0..1 on each axis, origin bottom-left, y up.
// Text+ Size: fraction of image HEIGHT. Text+ draws bigger than a browser at the same nominal size, by a factor
// that depends on the font (M0: JetBrains Mono 1.0833; M1: Inter 1.265, measured against rsvg glyph advances).

export const GRID_W = 1920;
export const GRID_H = 1080;
/** Text+ draws this much bigger than a browser at the same nominal size (JetBrains Mono, M0). */
export const TEXT_SIZE_FACTOR = 1.0833;
/** Per-font Text+ size factor. A font not listed uses TEXT_SIZE_FACTOR. */
export const TEXT_FACTOR: Record<string, number> = { "JetBrains Mono": 1.0833, Inter: 1.265 };
/** Text+ CharacterSpacing adds (spacing − 1) × this × the Text+ size (px) to each advance (M1, ±0.1 → ±31% at 88 px). */
export const SPACING_PER_SIZE = 1.786;

/** A length (width, height, stroke) in px → shape units. */
export const len = (px: number): number => px / GRID_W;
/** A point in px → shape Translate.X / Translate.Y. */
export const shapeXY = (x: number, y: number): [number, number] => [(x - GRID_W / 2) / GRID_W, -(y - GRID_H / 2) / GRID_W];
/** A point in px → Text+ / Transform Center. */
export const center = (x: number, y: number): [number, number] => [x / GRID_W, 1 - y / GRID_H];
/**
 * Per font AND style, calibrated against Chrome (HyperFrames) frames in M4: ink width of one line, Text+ / Chrome, at
 * 28–110 px: JetBrains Mono Regular 0.9944, Inter Regular 0.992, Medium 0.9887, SemiBold 0.985 (each × the M0/M1
 * factor). Bold has no Chrome reference (no Inter Bold in hyperframes/assets/fonts): it uses SemiBold's factor.
 */
export const TEXT_FACTOR_STYLE: Record<string, Record<string, number>> = {
  "JetBrains Mono": { Regular: 1.0772, Medium: 1.0772, SemiBold: 1.0772 },
  Inter: { Regular: 1.2549, Medium: 1.2507, SemiBold: 1.2460, Bold: 1.2460 },
};
const factor = (font?: string, style?: string): number =>
  (font && style ? TEXT_FACTOR_STYLE[font]?.[style] : undefined) ?? (font ? TEXT_FACTOR[font] ?? TEXT_SIZE_FACTOR : TEXT_SIZE_FACTOR);
/** A font size in px → Text+ Size, for a Text+ font name and style (default JetBrains Mono's factor). */
export const textSize = (px: number, font?: string, style?: string): number => px / GRID_H / factor(font, style);
/** CSS letter-spacing in px at font size fontPx → Text+ CharacterSpacing. */
export const charSpacing = (lsPx: number, fontPx: number, font?: string, style?: string): number =>
  1 + lsPx / (SPACING_PER_SIZE * textSize(fontPx, font, style) * GRID_H);
/** SVG rx on a w×h rect → sRectangle CornerRadius (0..1 of the short side, 1 = full pill). */
export const corner = (rx: number, w: number, h: number): number => {
  const half = Math.min(Math.abs(w), Math.abs(h)) / 2;
  return half > 0 ? Math.max(0, Math.min(1, rx / half)) : 0;
};

export type RGBA = { r: number; g: number; b: number; a: number };

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#ff0000", lime: "#00ff00", blue: "#0000ff" };

/** CSS colour (#rgb, #rrggbb, #rrggbbaa, rgb(), rgba(), a few names) → 0..1 RGBA. null for none/transparent/url(). */
export function parseColor(c: string | number | undefined | null | false): RGBA | null {
  if (c == null || c === false) return null;
  let s = String(c).trim().toLowerCase();
  if (!s || s === "none" || s === "transparent" || s.startsWith("url(")) return null;
  if (s === "currentcolor") return null;
  if (NAMED[s]) s = NAMED[s];
  if (s[0] === "#") {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    const ch = (x: string) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x) / 255);
    const al = parts[3] == null ? 1 : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
    return { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a: al };
  }
  return null;
}

/** 0..1 RGB → "#rrggbb" (for names and keys). */
export const hexOf = (c: RGBA): string =>
  "#" + [c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
