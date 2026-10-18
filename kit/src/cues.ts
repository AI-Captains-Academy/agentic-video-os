// cues.ts — the beat sheet: ONE list of timed events that drives BOTH the animation and the sound.
//
// The sync law: never time a sound by ear against a finished render. Put the event in the
// beat sheet, read its time in the animation code (beat("logo-in")), and let mix.mjs place
// the sound at the same time, offset by the sound's own measured hit point (manifest.json).
//
// A beat sheet is plain JSON so node tools (mix, sync-check, review page) read the same file:
// {
//   "id": "showcase-rm", "fps": 30, "duration": 14, "bpm": 110,
//   "cues": [
//     { "id": "title-in", "t": 0.6, "sfx": "whoosh-soft", "gain": -3 },
//     { "id": "card-in", "t": 1.4, "sfx": "pop" },
//     { "id": "sting", "t": 0, "sting": "sting-open-bright" }
//   ]
// }

export type Cue = {
  id: string;
  t: number; // seconds — the moment the VISUAL event lands (impact, reveal, click)
  sfx?: string; // sound library id (sound/library/manifest.json)
  sting?: string; // music sting id (≤ 5 s)
  gain?: number; // dB trim on top of the manifest's normalized level
  pan?: number; // -1 (left) .. 1 (right)
  rate?: number; // playback rate (pitch shift); 1 = as recorded
  vary?: number; // seed: picks a variant when the library has several takes (avoids repetition)
  note?: string; // why this cue exists (for the review page)
  duck?: number; // dB to duck everything else for the sting's length (stings only)
  /** Typing macro: expands into one `sfx` cue per character, timed by typedKeyTimes(). The
   *  animation reads the SAME entry (typingOf) to drive typed(), so keys and letters can't drift. */
  typing?: { text: string; cps?: number; seed?: number; jitter?: number; every?: number };
  texture?: boolean; // dense texture cue (keystrokes): exempt from density warnings + sync-check
};
export type BeatSheet = { id: string; fps: number; duration: number; bpm?: number; cues: Cue[] };

import { typedKeyTimes } from "./motion";

/** Read a typing macro back out of the sheet (for the animation side). */
export function typingOf(sheet: BeatSheet, id: string): { text: string; t0: number; cps: number; seed: number; jitter: number } {
  const c = sheet.cues.find((x) => x.id === id);
  if (!c || !c.typing) throw new Error(`typing cue "${id}" not in sheet ${sheet.id}`);
  return { text: c.typing.text, t0: c.t, cps: c.typing.cps ?? 32, seed: c.typing.seed ?? 7, jitter: c.typing.jitter ?? 0.45 };
}

/** Expand macros (typing) into plain cues. Every consumer calls this first. */
export function expandCues(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  for (const c of cues) {
    if (!c.typing) { out.push(c); continue; }
    const { text, cps = 32, seed = 7, jitter = 0.45, every = 1 } = c.typing;
    const times = typedKeyTimes(text, c.t, cps, { seed, jitter });
    times.forEach((t, i) => {
      if (i % every) return;
      if (!c.sfx) return;
      out.push({ id: `${c.id}-k${i}`, t: +t.toFixed(4), sfx: c.sfx, gain: c.gain, pan: c.pan, texture: true, vary: i, note: `key "${text[i]}"` });
    });
  }
  return out.sort((a, b) => a.t - b.t);
}

const fnv = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

/**
 * Resolve variant groups (e.g. "key" → key-1..key-6) to concrete sound ids. Deterministic and
 * never repeats the previous pick, so a run of keystrokes doesn't machine-gun one sample.
 * mix.mjs, the HyperFrames preview and the Remotion preview all call this → identical takes.
 */
export function resolveCues(cues: Cue[], variants: Record<string, string[]> = {}): Cue[] {
  const last: Record<string, string> = {};
  return expandCues(cues).sort((a, b) => a.t - b.t).map((c) => {
    const out = { ...c };
    for (const k of ["sfx", "sting"] as const) {
      const id = c[k];
      const g = id ? variants[id] : undefined;
      if (!id || !g || !g.length) continue;
      let i = Math.floor(fnv(c.id + (c.vary ?? 0)) * g.length);
      if (g[i] === last[id]) i = (i + 1) % g.length;
      last[id] = g[i];
      out[k] = g[i];
    }
    return out;
  });
}

/** Lookup helper: beat(sheet)("title-in") → seconds. Throws on a missing id (catches typos early). */
export function beats(sheet: BeatSheet): (id: string) => number {
  const m = new Map(sheet.cues.map((c) => [c.id, c.t]));
  return (id: string) => {
    const v = m.get(id);
    if (v == null) throw new Error(`beat "${id}" not in sheet ${sheet.id}`);
    return v;
  };
}

/** Frame helpers for Remotion. */
export const toFrame = (t: number, fps: number): number => Math.round(t * fps);
export const toSec = (f: number, fps: number): number => f / fps;

/** Build a sheet fluently in code (then export to JSON with JSON.stringify). */
export function sheet(id: string, duration: number, fps = 30, bpm?: number) {
  const cues: Cue[] = [];
  const api = {
    cue(id: string, t: number, extra: Omit<Cue, "id" | "t"> = {}) { cues.push({ id, t, ...extra }); return api; },
    done(): BeatSheet { return { id, fps, duration, bpm, cues: [...cues].sort((a, b) => a.t - b.t) }; },
  };
  return api;
}

/** Quantize a time to the nearest beat or subdivision of a tempo (for stings/music alignment). */
export const quantize = (t: number, bpm: number, sub = 1, offset = 0): number => {
  const step = 60 / bpm / sub;
  return offset + Math.round((t - offset) / step) * step;
};

/**
 * Density guard: returns cues that sit closer than `minGap` seconds to the previous SFX cue.
 * Too many sounds in a row reads as noise; the house rule is ≥ 120 ms between SFX hits,
 * and no more than ~3 hits per second sustained.
 */
export function crowded(sheetOrCues: BeatSheet | Cue[], minGap = 0.12): Cue[] {
  const cs = expandCues(Array.isArray(sheetOrCues) ? sheetOrCues : sheetOrCues.cues).filter((c) => c.sfx && !c.texture).sort((a, b) => a.t - b.t);
  const bad: Cue[] = [];
  for (let i = 1; i < cs.length; i++) if (cs[i].t - cs[i - 1].t < minGap) bad.push(cs[i]);
  return bad;
}
