// fusion/luax.ts — Lua building blocks for recipe ports (M3): beat ramps, UTF-8 text widths, number format.
//
// Every helper has a JS twin with the SAME arithmetic, so a port's Fusion frame and the JS recipe drawn at the same
// time agree (checked offline in a Lua VM, then in Resolve against HyperFrames frames):
//   R2  ↔ core.r2           MW ↔ recipes/util monoWidth (chars)    SW ↔ recipes/util sansWidth
//   IW  ↔ svg.interWidth     FMT ↔ fmtCount                        ramp ↔ rampAt
// They are registered in life.ts HELPERS, so an expression carries only the helpers it uses.

import { clamp, Ease, easeIn, easeInOut, easeOut, expoOut, houseInOut, houseOut, lerp, linear, quartOut, quintOut, backOut, ease } from "../core";
import { INTER_ADVANCE } from "./interMetrics";
import { EaseName, HELPERS, n } from "./life";

/** A Lua string literal with every non-printable or non-ASCII byte as a decimal escape (the .comp stays ASCII). */
export function luaLit(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let o = '"';
  for (const b of bytes) {
    if (b === 34) o += '\\"';
    else if (b === 92) o += "\\\\";
    else if (b >= 32 && b < 127) o += String.fromCharCode(b);
    else o += "\\" + b;
  }
  return o + '"';
}

// ---------- Lua helpers ------------------------------------------------------------------
const UTF8 = '"[\\1-\\127\\194-\\244][\\128-\\191]*"';
HELPERS.R2 = { deps: [], src: "local function R2(x) return math.floor(x*100+0.5)/100 end" };
/** Characters in a UTF-8 string (continuation bytes dropped; proven in M0). */
HELPERS.MW = { deps: [], src: 'local function MW(s) return string.len((string.gsub(s, "[\\128-\\191]", ""))) end' };
/** recipes/util.ts sansWidth (the kit's layout estimate for Inter 500–600, −0.02 em). */
HELPERS.SW = {
  deps: [],
  src: `local function SW(s, z) local w, k = 0, 0 for c in string.gmatch(s, ${UTF8}) do k = k+1 ` +
    `if #c == 1 and string.find("ilIj.,'!|:;", c, 1, true) then w = w+0.27 elseif #c == 1 and string.find("rtf", c, 1, true) then w = w+0.38 ` +
    `elseif #c == 1 and string.find("mwMW", c, 1, true) then w = w+0.86 elseif #c == 1 and c >= "A" and c <= "Z" then w = w+0.68 ` +
    `elseif c == " " then w = w+0.26 else w = w+0.55 end end return (w-0.02*k)*z end`,
};
const interTable = (w: number) =>
  "{" + Object.entries(INTER_ADVANCE[w]).map(([c, v]) => `[${luaLit(c)}]=${n(v)}`).join(",") + "}";
for (const w of [400, 500, 600, 700]) HELPERS[`IA${w}`] = { deps: [], src: `local IA${w} = ${interTable(w)}` };
/** svg.ts interWidth: measured Inter advances (0.55 em for unknown glyphs) + letter-spacing per character. */
HELPERS.IW = { deps: [], src: `local function IW(s, z, A, ls) local e, k = 0, 0 for c in string.gmatch(s, ${UTF8}) do k = k+1 e = e+(A[c] or 0.55) end return (e+ls*k)*z end` };
/** fmtCount: round half up at d decimals, thousands separator, prefix / suffix. */
HELPERS.FMT = {
  deps: [],
  src: "local function FMT(v, d, sep, pre, suf) local P = 10^d local r = math.floor(v*P+0.5) local neg = r < 0 if neg then r = -r end " +
    'local s = string.format("%.0f", r) local fr = "" if d > 0 then while #s < d+1 do s = "0"..s end fr = "."..string.sub(s, -d) s = string.sub(s, 1, #s-d) end ' +
    'if sep ~= "" then local i = #s % 3 if i == 0 then i = 3 end local o = string.sub(s, 1, i) while i < #s do o = o..sep..string.sub(s, i+1, i+3) i = i+3 end s = o end ' +
    'return pre..(neg and "-" or "")..s..fr..suf end',
};

/** Inter weight bucket that interWidth() uses. */
export const interW = (weight: number): 400 | 500 | 600 | 700 => (weight >= 700 ? 700 : weight >= 600 ? 600 : weight >= 500 ? 500 : 400);

// ---------- JS twins -------------------------------------------------------------------------
/** The JS ease for each EaseName (the Lua side is life.ts EASES). */
export const EASE_JS: Record<EaseName, Ease> = { houseOut, houseInOut, quartOut, quintOut, easeOut, easeIn, easeInOut, expoOut, backOut, ease, linear };

/** fmtCount(1234.5, { decimals: 2, sep: ",", prefix: "$" }) → "$1,234.50". Same rounding as the Lua FMT. */
export function fmtCount(v: number, o: { decimals?: number; sep?: string; prefix?: string; suffix?: string } = {}): string {
  const d = o.decimals ?? 0, P = Math.pow(10, d);
  let r = Math.floor(v * P + 0.5);
  const neg = r < 0;
  if (neg) r = -r;
  let s = r.toFixed(0), fr = "";
  if (d > 0) { s = s.padStart(d + 1, "0"); fr = "." + s.slice(-d); s = s.slice(0, s.length - d); }
  if (o.sep) { let i = s.length % 3 || 3, out = s.slice(0, i); while (i < s.length) { out += o.sep + s.slice(i, i + 3); i += 3; } s = out; }
  return (o.prefix ?? "") + (neg ? "-" : "") + s + fr + (o.suffix ?? "");
}

// ---------- beat ramps -----------------------------------------------------------------------
/** A value that moves from `from` to `to` over [at, at + dur] seconds with an ease. Each ramp is a set of beat controls. */
export type Ramp = { at: number; dur?: number; from?: number; to?: number; ease?: EaseName };
export type RRamp = { at: number; dur: number; from: number; to: number; ease: EaseName };

export const fullRamp = (r: Ramp | number | undefined, def: Omit<RRamp, "at"> & { at?: number }): RRamp => {
  const o: Ramp = typeof r === "number" ? { at: r } : r ?? { at: def.at ?? 0 };
  return { at: o.at, dur: o.dur ?? def.dur, from: o.from ?? def.from, to: o.to ?? def.to, ease: o.ease ?? def.ease };
};

/** The ramp's value at t (seconds). dur 0 = a step at `at`. */
export function rampAt(t: number, r: RRamp): number {
  const p = r.dur > 0 ? clamp((t - r.at) / r.dur) : t >= r.at ? 1 : 0;
  return lerp(r.from, r.to, EASE_JS[r.ease](p));
}

/** Snap a ramp's times to whole frames (the controls are frames). */
export const snapRamp = (r: RRamp, fps: number): RRamp => ({ ...r, at: Math.round(r.at * fps) / fps, dur: Math.round(r.dur * fps) / fps });
