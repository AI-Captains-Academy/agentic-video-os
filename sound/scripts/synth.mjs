// synth.mjs — recipes for the locally synthesized half of the sound library.
// Every sound is original, deterministic (seeded). Musical recipes default to D Lydian,
// (D E F# G# A B C#) — bright, open, "future" without hype. Tempo for musical stings: 110 BPM.
//
// Each recipe: { cat, hit, desc, make() → stereo buffer }
//   cat  — category (sets default mix level in build-library.mjs)
//   hit  — seconds into the file where the sound "lands" (the moment that syncs to the visual).
//          A number, or "onset" / "peak" to measure it from the audio.
//
// Sonic palette rules (docs/SOUND-DESIGN.md): soft transients, no harsh highs above ~9 kHz,
// no glitch/bitcrush (anti-brand), short tails, a little shared room reverb so it all sits in
// one space.

import {
  SR, addMono, addStereo, adExp, adsr, bell, biquad, burst, filt, glide, kick, mono, noise, noteHz, osc, pad,
  pingpong, pluck, reverb, reverse, rng, smooth, stereo, TAU,
} from "./lib/dsp.mjs";

const BPM = 110, BEAT = 60 / BPM;
const ROOM = { room: 0.7, damp: 0.45, wet: 0.16, tail: 0.9 }; // the shared small room
const HALL = { room: 0.86, damp: 0.3, wet: 0.3, tail: 2.2, width: 1 }; // stings

const toStereo = (m, pan = 0, gain = 1) => addMono(stereo(m.length / SR), m, 0, gain, pan);
const roomy = (b, o = {}) => reverb(b, { ...ROOM, ...o });

// ---------- building blocks -----------------------------------------------------------
/** Band-passed noise whoosh. Pan travels from panA to panB. Peak at `peakAt` (s). */
function whoosh(dur, o = {}) {
  const peakAt = o.peakAt ?? dur * 0.55, fA = o.fA ?? 500, fB = o.fB ?? 3200, q = o.q ?? 0.9;
  const nz = noise(o.seed ?? 11), nz2 = noise((o.seed ?? 11) + 1), bp = biquad("bp", fA, q), bp2 = biquad("bp", fA * 2, q * 1.6), lp = biquad("lp", o.lp ?? 7000, 0.7);
  const out = stereo(dur), panA = o.panA ?? -0.7, panB = o.panB ?? 0.7;
  for (let i = 0; i < out.L.length; i++) {
    const t = i / SR, k = t / dur;
    // asymmetric bell: slow-ish swell, faster fall (air moving past)
    const env = t < peakAt ? Math.pow(smooth(t / peakAt), 1.6) : Math.exp(-(t - peakAt) / ((dur - peakAt) * 0.32));
    const f = fA * Math.pow(fB / fA, t < peakAt ? smooth(t / peakAt) : 1 - 0.35 * smooth((t - peakAt) / (dur - peakAt)));
    bp.set(f, q); bp2.set(f * 2.1, q * 1.6);
    const v = lp(bp(nz()) * 0.9 + bp2(nz2()) * 0.35) * env;
    const pan = panA + (panB - panA) * smooth(k), a = (pan + 1) * Math.PI / 4;
    out.L[i] = v * Math.cos(a) * 1.4; out.R[i] = v * Math.sin(a) * 1.4;
  }
  return out;
}

/** A small, warm synth "voice" chirp — sine core + a hint of formant-filtered saw. */
function voice(dur, pitch, amp, o = {}) {
  const out = mono(dur), s1 = osc("sine"), s2 = osc("saw"), s3 = osc("sine");
  const f1 = biquad("bp", o.f1 ?? 1250, 3.2), f2 = biquad("bp", o.f2 ?? 2700, 4), lp = biquad("lp", o.lp ?? 6500, 0.7);
  const vr = o.vibRate ?? 24, vd = o.vibDepth ?? 0.012;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, p = pitch(t) * (1 + vd * Math.sin(TAU * vr * t));
    const sw = s2(p);
    out[i] = lp(0.62 * s1(p) + 0.12 * s3(p * 2) + 0.22 * f1(sw) + 0.14 * f2(sw)) * amp(t);
  }
  return out;
}
/** One syllable: glide fA→fB over dur with a curve; returns {pitch, amp} fns relative to t0. */
const syl = (t0, dur, fA, fB, o = {}) => ({
  t0, dur,
  pitch: (t) => fA * Math.pow(fB / fA, Math.pow(Math.max(0, Math.min(1, (t - t0) / dur)), o.curve ?? 0.7)),
  amp: (t) => { const x = t - t0; if (x < 0 || x > dur + 0.04) return 0; const a = Math.min(1, x / (o.att ?? 0.012)); const r = x > dur ? 1 - (x - dur) / 0.04 : 1; return a * r * (o.lvl ?? 1) * (1 - 0.25 * (x / dur)); },
});
/** Render a run of syllables as one voice line. */
function line(syls, o = {}) {
  const end = Math.max(...syls.map((s) => s.t0 + s.dur)) + 0.08;
  const at = (t) => syls.find((s) => t >= s.t0 && t <= s.t0 + s.dur + 0.04) || null;
  let lastP = syls[0].pitch(syls[0].t0);
  const pitch = (t) => { const s = at(t); if (s) lastP = s.pitch(t); return lastP; };
  const amp = (t) => syls.reduce((m, s) => Math.max(m, s.amp(t)), 0);
  return voice(end, pitch, amp, o);
}

/** A rounded pop: a pitch sweep up from `base` by `rise` Hz, decay `tau`, plus a short noise click. */
function popV(base, rise, tau, seed, clickF = 1800) {
  const b = stereo(0.16);
  addMono(b, glide(0.13, (t) => base + rise * Math.min(1, t / 0.022), (t) => adExp(t, 0.001, tau)), 0, 0.9);
  addMono(b, burst(0.02, { f: clickF, q: 1.2, tau: 0.002, seed }), 0, 0.25);
  return roomy(b, { wet: 0.12 });
}
/** Strummed chord of plucks (mono sum, slight stagger). */
function strum(notes, dur, o = {}) {
  const out = stereo(dur);
  notes.forEach((n, i) => addMono(out, pluck(noteHz(n), dur, { bright: o.bright ?? 0.5, decay: o.decay ?? 0.9965, seed: 20 + i }), i * (o.gap ?? 0.016), (o.gain ?? 0.38), ((i / Math.max(1, notes.length - 1)) - 0.5) * (o.spread ?? 0.8)));
  return out;
}
/** Bells at times: [[note, t, gain, pan], ...] */
function bells(list, dur, o = {}) {
  const out = stereo(dur);
  for (const [n, t, g = 0.3, pan = 0] of list) addMono(out, bell(noteHz(n), Math.min(dur - t, o.len ?? 2.2), { ratio: o.ratio ?? 3.5, index: o.index ?? 2.6, tau: o.tau ?? 0.7, itau: o.itau ?? 0.18 }), t, g, pan);
  return out;
}
/** Soft keyboard key: clack + thock + release click. */
function key(seed) {
  const r = rng(seed), out = stereo(0.16);
  const f = 1700 + r() * 1400;
  addMono(out, burst(0.05, { f, q: 1.8, tau: 0.006, seed }), 0, 0.9, (r() - 0.5) * 0.3);
  addMono(out, glide(0.06, () => 170 + r() * 40, (t) => adExp(t, 0.001, 0.012)), 0.001, 0.45);
  addMono(out, burst(0.03, { f: f * 1.3, q: 2.5, tau: 0.004, seed: seed + 50 }), 0.055 + r() * 0.03, 0.28, (r() - 0.5) * 0.3);
  return out;
}
function riser(dur, o = {}) {
  const out = stereo(dur), nz = noise(o.seed ?? 31), bp = biquad("bp", 400, 1.2), s = osc("sine"), s2 = osc("sine");
  const f0 = noteHz(o.from ?? "D3"), f1 = noteHz(o.to ?? "D5");
  for (let i = 0; i < out.L.length; i++) {
    const t = i / SR, k = t / dur, env = Math.pow(k, 2.2);
    bp.set(400 * Math.pow(18, k), 1.2);
    const tone = (s(f0 * Math.pow(f1 / f0, k)) * 0.5 + s2(f0 * 1.5 * Math.pow(f1 / f0, k)) * 0.25) * env * (o.tone ?? 0.5);
    const v = bp(nz()) * env * 0.9 + tone;
    const w = Math.sin(TAU * (2 + 8 * k) * t) * 0.35 * k; // widening shimmer
    out.L[i] = v * (1 + w) * 0.7; out.R[i] = v * (1 - w) * 0.7;
  }
  return out;
}
/** Reverse swell: a reversed reverb tail that rises into t = dur. */
function revSwell(dur, o = {}) {
  const src = stereo(0.08);
  addMono(src, burst(0.08, { f: o.f ?? 2200, q: 0.7, tau: 0.02, seed: o.seed ?? 41 }), 0, 1);
  addMono(src, bell(noteHz(o.note ?? "A4"), 0.08, { index: 3, tau: 0.05 }), 0, 0.6);
  const wet = reverb(src, { room: 0.9, damp: 0.25, wet: 1, dry: 0, tail: dur });
  const r = reverse(wet), n = Math.round(dur * SR);
  return { L: r.L.slice(r.L.length - n), R: r.R.slice(r.R.length - n) };
}
const silenceTo = (b, dur) => { const o = stereo(dur); addStereo(o, b, 0, 1); return o; };

// ---------- recipes -------------------------------------------------------------------
export const RECIPES = {
  // --- air / motion ---
  "whoosh-soft": { cat: "whoosh", hit: "peak", desc: "Gentle left→right air pass. Default element entrance.", make: () => roomy(whoosh(0.7, { peakAt: 0.36, fA: 420, fB: 2600, seed: 11 })) },
  "whoosh-fast": { cat: "whoosh", hit: "peak", desc: "Quick swipe. Slides, fast moves, speed smears.", make: () => roomy(whoosh(0.42, { peakAt: 0.2, fA: 700, fB: 4200, q: 1.1, seed: 12 })) },
  "whoosh-deep": { cat: "whoosh", hit: "peak", desc: "Lower, larger air. Scene seams, big panels.", make: () => roomy(whoosh(1.0, { peakAt: 0.55, fA: 220, fB: 1500, q: 0.8, seed: 13 }), { wet: 0.22 }) },
  "swish-up": { cat: "whoosh", hit: "peak", desc: "Short upward swish. Things rising in.", make: () => roomy(whoosh(0.35, { peakAt: 0.22, fA: 900, fB: 5200, q: 1.3, panA: 0, panB: 0.2, seed: 14 })) },
  "swish-down": { cat: "whoosh", hit: "peak", desc: "Short downward swish. Drops, exits.", make: () => roomy(whoosh(0.35, { peakAt: 0.14, fA: 4800, fB: 800, q: 1.3, panA: 0.2, panB: 0, seed: 15 })) },
  "caret-sweep": { cat: "whoosh", hit: "peak", desc: "Tuned to the caretWipe seam: a bright bar crossing the frame.", make: () => {
    const b = whoosh(0.75, { peakAt: 0.42, fA: 600, fB: 3600, q: 1.4, panA: -0.9, panB: 0.9, seed: 16 });
    addMono(b, glide(0.75, (t) => noteHz("A5") * Math.pow(2, t * 0.6), (t) => Math.sin(Math.PI * Math.min(1, t / 0.75)) * 0.06), 0, 1, 0);
    return roomy(b);
  } },
  "slide": { cat: "whoosh", hit: "onset", desc: "Soft friction slide. Cards sliding into place.", make: () => {
    const out = mono(0.38), nz = noise(17), lp = biquad("lp", 1400, 0.6), bp = biquad("bp", 900, 0.8);
    for (let i = 0; i < out.length; i++) { const t = i / SR; out[i] = (lp(nz()) * 0.6 + bp(nz()) * 0.4) * Math.sin(Math.PI * Math.min(1, t / 0.38)) * (1 - t / 0.5); }
    return roomy(toStereo(out, 0.1, 1.2));
  } },

  // --- UI ---
  "tick": { cat: "ui", hit: "onset", desc: "Crisp UI tick. Small items appearing, list rows, steps.", make: () => { const b = stereo(0.08); addMono(b, burst(0.04, { f: 4200, q: 2.2, tau: 0.003, seed: 21 }), 0, 0.8); addMono(b, glide(0.04, () => 2350, (t) => adExp(t, 0.0005, 0.006)), 0, 0.35); return roomy(b, { wet: 0.08 }); } },
  "tick-soft": { cat: "ui", hit: "onset", desc: "Muted tick. Secondary items, dense staggers.", make: () => { const b = stereo(0.08); addMono(b, burst(0.04, { f: 2600, q: 1.6, tau: 0.004, seed: 22 }), 0, 0.7); addMono(b, glide(0.05, () => 1500, (t) => adExp(t, 0.0005, 0.008)), 0, 0.3); return roomy(b, { wet: 0.08 }); } },
  "click": { cat: "ui", hit: "onset", desc: "Mouse/trackpad click (press + release). Cursor clicks, button presses.", make: () => { const b = stereo(0.12); addMono(b, burst(0.03, { f: 2800, q: 2, tau: 0.003, seed: 23 }), 0, 0.9); addMono(b, glide(0.03, () => 900, (t) => adExp(t, 0.0005, 0.005)), 0, 0.3); addMono(b, burst(0.03, { f: 3600, q: 2.4, tau: 0.0025, seed: 24 }), 0.062, 0.5); return roomy(b, { wet: 0.07 }); } },
  "key-1": { cat: "ui", hit: "onset", desc: "Keystroke (variant 1 of 6). Use via variants: key.", make: () => roomy(key(101), { wet: 0.06 }) },
  "key-2": { cat: "ui", hit: "onset", desc: "Keystroke (variant 2 of 6).", make: () => roomy(key(102), { wet: 0.06 }) },
  "key-3": { cat: "ui", hit: "onset", desc: "Keystroke (variant 3 of 6).", make: () => roomy(key(103), { wet: 0.06 }) },
  "key-4": { cat: "ui", hit: "onset", desc: "Keystroke (variant 4 of 6).", make: () => roomy(key(104), { wet: 0.06 }) },
  "key-5": { cat: "ui", hit: "onset", desc: "Keystroke (variant 5 of 6).", make: () => roomy(key(105), { wet: 0.06 }) },
  "key-6": { cat: "ui", hit: "onset", desc: "Keystroke (variant 6 of 6).", make: () => roomy(key(106), { wet: 0.06 }) },
  "keys-run": { cat: "ui", hit: "onset", desc: "~1.1 s of human typing. Under a typed() line when per-key cues are too many.", make: () => {
    const r = rng(7), b = stereo(1.3); let t = 0;
    for (let i = 0; i < 11; i++) { addStereo(b, key(200 + i), t, 0.8 + r() * 0.3); t += 0.07 + r() * 0.06 + (i === 5 ? 0.12 : 0); }
    return roomy(b, { wet: 0.06 });
  } },
  "enter": { cat: "ui", hit: "onset", desc: "Return key — heavier keystroke. The moment a command is sent.", make: () => { const b = stereo(0.2); addStereo(b, key(301), 0, 1.1); addMono(b, glide(0.12, () => 110, (t) => adExp(t, 0.001, 0.03)), 0, 0.5); return roomy(b, { wet: 0.08 }); } },
  "blip": { cat: "ui", hit: "onset", desc: "Soft data blip. A value updates, a node lights.", make: () => roomy(toStereo(glide(0.09, () => noteHz("A5"), (t) => adExp(t, 0.002, 0.03), "tri"), 0, 0.8), { wet: 0.12 }) },
  "blip-up": { cat: "ui", hit: "onset", desc: "Two-note rising blip. Success, connect, add.", make: () => { const b = stereo(0.25); addMono(b, glide(0.09, () => noteHz("A5"), (t) => adExp(t, 0.002, 0.03), "tri"), 0, 0.7); addMono(b, glide(0.12, () => noteHz("E6"), (t) => adExp(t, 0.002, 0.04), "tri"), 0.075, 0.7); return roomy(b, { wet: 0.12 }); } },
  "blip-down": { cat: "ui", hit: "onset", desc: "Two-note falling blip. Remove, disconnect, close.", make: () => { const b = stereo(0.25); addMono(b, glide(0.09, () => noteHz("E6"), (t) => adExp(t, 0.002, 0.03), "tri"), 0, 0.7); addMono(b, glide(0.12, () => noteHz("A5"), (t) => adExp(t, 0.002, 0.04), "tri"), 0.075, 0.7); return roomy(b, { wet: 0.12 }); } },
  "pop": { cat: "pop", hit: "onset", desc: "Rounded pop. Element pops in (enter: pop), bubbles, badges.", make: () => { const b = stereo(0.15); addMono(b, glide(0.12, (t) => 280 + 700 * Math.min(1, t / 0.022), (t) => adExp(t, 0.001, 0.035)), 0, 0.9); addMono(b, burst(0.02, { f: 1800, q: 1.2, tau: 0.002, seed: 25 }), 0, 0.25); return roomy(b, { wet: 0.12 }); } },
  "pop-high": { cat: "pop", hit: "onset", desc: "Smaller, higher pop. Emotes, small badges.", make: () => { const b = stereo(0.12); addMono(b, glide(0.1, (t) => 520 + 1100 * Math.min(1, t / 0.018), (t) => adExp(t, 0.001, 0.028)), 0, 0.85); return roomy(b, { wet: 0.12 }); } },
  "pop-low": { cat: "pop", hit: "onset", desc: "Bigger, lower pop. Panels, large cards.", make: () => { const b = stereo(0.2); addMono(b, glide(0.18, (t) => 150 + 380 * Math.min(1, t / 0.03), (t) => adExp(t, 0.001, 0.06)), 0, 1); addMono(b, burst(0.03, { f: 1100, q: 1, tau: 0.003, seed: 26 }), 0, 0.2); return roomy(b, { wet: 0.14 }); } },
  "counter-roll": { cat: "ui", hit: "onset", desc: "1 s accelerating tick roll. Under a number counting up.", make: () => {
    const b = stereo(1.1); let t = 0, i = 0;
    while (t < 1.0) { addMono(b, glide(0.03, () => 1800 + i * 40, (x) => adExp(x, 0.0005, 0.006)), t, 0.5 * (0.6 + 0.4 * (t / 1.0)), Math.sin(i) * 0.3); t += 0.085 * Math.pow(0.93, i); i++; }
    return roomy(b, { wet: 0.08 });
  } },
  "cell-fill": { cat: "ui", hit: "onset", desc: "Granular tick cascade. Under the blockWipe seam / grid fills.", make: () => {
    const b = stereo(0.75), r = rng(9);
    for (let i = 0; i < 26; i++) { const t = Math.pow(i / 26, 0.8) * 0.6; addMono(b, burst(0.02, { f: 2000 + r() * 3000, q: 2.5, tau: 0.0025, seed: 400 + i }), t, 0.35 + r() * 0.2, -0.9 + (i / 26) * 1.8); }
    return roomy(b, { wet: 0.1 });
  } },
  "scan": { cat: "ui", hit: "onset", desc: "Soft rising scan tone. scanReveal seam, 'reading' moments.", make: () => {
    const b = stereo(0.7); addMono(b, glide(0.7, (t) => 420 * Math.pow(5, t / 0.7), (t) => Math.sin(Math.PI * Math.min(1, t / 0.7)) * 0.18, "sine"), 0, 1);
    addMono(b, burst(0.7, { type: "bp", f: 3000, q: 3, a: 0.3, tau: 0.25, seed: 27 }), 0, 0.2);
    return roomy(b, { wet: 0.18 });
  } },
  "notify": { cat: "ui", hit: "onset", desc: "Soft notification ding. A message/toast arrives.", make: () => { const b = bells([["D6", 0, 0.5, 0], ["A6", 0.09, 0.3, 0.15]], 1.0, { index: 1.6, tau: 0.35 }); return roomy(b, { wet: 0.2 }); } },
  "confirm": { cat: "ui", hit: "onset", desc: "Two-tone success. Task done, check mark lands.", make: () => { const b = bells([["A5", 0, 0.45, -0.1], ["D6", 0.1, 0.5, 0.1]], 1.1, { index: 1.4, tau: 0.4 }); return roomy(b, { wet: 0.2 }); } },
  "error": { cat: "ui", hit: "onset", desc: "Gentle negative bonk (never harsh): A3 then F3. Wrong path, blocked.", make: () => {
    const b = stereo(0.45);
    for (const [n, at] of [["A3", 0], ["F3", 0.12]]) { const m = glide(0.3, () => noteHz(n), (t) => adExp(t, 0.002, 0.07), "tri"); filt(m, biquad("lp", 1200, 0.7)); addMono(b, m, at, 0.85); }
    return roomy(b, { wet: 0.12 });
  } },

  // --- impacts ---
  "thump": { cat: "impact", hit: "onset", desc: "Soft low landing. Cards settle, elements land.", make: () => { const b = stereo(0.4); addMono(b, kick(0.35, { f0: 95, f1: 48, atau: 0.11 }), 0, 0.9); const n = burst(0.08, { type: "lp", f: 700, q: 0.7, tau: 0.02, seed: 28 }); addMono(b, n, 0, 0.35); return roomy(b, { wet: 0.1 }); } },
  "impact-soft": { cat: "impact", hit: "onset", desc: "Rounded hit with a short tail. Title lands, key reveal.", make: () => { const b = stereo(0.9); addMono(b, kick(0.8, { f0: 130, f1: 42, atau: 0.24 }), 0, 1); addMono(b, burst(0.12, { type: "bp", f: 1400, q: 0.8, tau: 0.03, seed: 29 }), 0, 0.4); return reverb(b, { room: 0.8, damp: 0.4, wet: 0.2, tail: 1.2 }); } },
  "impact-hit": { cat: "impact", hit: "onset", desc: "Bigger cinematic hit. The ONE big reveal per clip.", make: () => { const b = stereo(1.6); addMono(b, kick(1.4, { f0: 160, f1: 36, ptau: 0.06, atau: 0.45 }), 0, 1); addMono(b, burst(0.2, { type: "bp", f: 1000, q: 0.6, tau: 0.05, seed: 30 }), 0, 0.6); addMono(b, burst(0.4, { type: "hp", f: 4000, q: 0.7, tau: 0.12, seed: 31 }), 0.005, 0.12); return reverb(b, { ...HALL, wet: 0.24 }); } },
  "riser-short": { cat: "riser", hit: "peak", desc: "0.8 s noise + tone riser that peaks at its end. Lead into a hit.", make: () => riser(0.8, { from: "D3", to: "A4", seed: 32 }) },
  "riser-long": { cat: "riser", hit: "peak", desc: "1.6 s riser. Builds into the main reveal.", make: () => riser(1.6, { from: "A2", to: "D5", seed: 33, tone: 0.6 }) },
  "rev-swell": { cat: "riser", hit: "peak", desc: "Reversed reverb swell that sucks into the hit point (0.9 s).", make: () => revSwell(0.9) },

  // --- sparkle ---
  "sparkle": { cat: "sparkle", hit: "onset", desc: "Three high bell glints. Spark emote, highlight, 'nice'.", make: () => roomy(bells([["F#6", 0, 0.32, -0.4], ["C#7", 0.06, 0.26, 0.3], ["A6", 0.12, 0.22, 0]], 1.2, { index: 1.8, tau: 0.3 }), { wet: 0.26 }) },
  "shimmer": { cat: "sparkle", hit: "onset", desc: "Scale-tone shimmer with ping-pong echo. Idea beats, magic moments.", make: () => { const r = rng(5), notes = ["D6", "E6", "F#6", "G#6", "A6", "C#7"], list = []; for (let i = 0; i < 9; i++) list.push([notes[Math.floor(r() * notes.length)], i * 0.045, 0.2, (r() - 0.5) * 1.4]); return roomy(pingpong(bells(list, 1.4, { index: 1.2, tau: 0.35 }), 0.16, 0.35, 0.3, 0.8), { wet: 0.2 }); } },


  // --- musical stings (≤ 5 s, D Lydian, 110 BPM) ---
  "sting-open": { cat: "sting", hit: 0.72, desc: "3.4 s opener: riser → Dmaj9 pluck strum + bell + sub on the hit (0.72 s).", make: () => {
    const b = stereo(4.6);
    addStereo(b, riser(0.72, { from: "A2", to: "A4", seed: 61, tone: 0.35 }), 0, 0.55);
    addMono(b, kick(0.9, { f0: 120, f1: 40, atau: 0.3 }), 0.72, 0.75);
    addStereo(b, strum(["D3", "A3", "E4", "F#4", "C#5"], 3.4, { gap: 0.014, gain: 0.34 }), 0.72, 1);
    addStereo(b, bells([["A5", 0.72, 0.3, 0.2], ["F#6", 0.72 + BEAT, 0.16, -0.3], ["G#6", 0.72 + BEAT * 1.5, 0.12, 0.35]], 4.6, { index: 1.8, tau: 0.9 }), 0, 1);
    addStereo(b, pad(["D3", "A3", "E4", "F#4"], 2.2, { attack: 0.5, release: 1.2, cutoff: 1400 }), 0.72, 0.5);
    return silenceTo(reverb(b, HALL), 5.0);
  } },
  "sting-open-soft": { cat: "sting", hit: 0.45, desc: "2.8 s gentle opener: pad swell + bell D6 at 0.45 s. Calm topics.", make: () => {
    const b = stereo(4.2);
    addStereo(b, pad(["D3", "A3", "C#4", "E4", "F#4"], 1.8, { attack: 0.45, release: 1.4, cutoff: 1800 }), 0, 0.7);
    addStereo(b, bells([["D6", 0.45, 0.3, 0], ["A6", 0.45 + BEAT, 0.14, 0.3]], 4.2, { index: 1.4, tau: 1.1 }), 0, 1);
    return silenceTo(reverb(b, HALL), 4.4);
  } },
  "sting-idea": { cat: "sting", hit: 0, desc: "1.8 s ascending scale arpeggio + shimmer. The idea/bulb beat.", make: () => {
    const b = stereo(2.6), notes = ["D5", "F#5", "A5", "C#6", "E6", "G#6"];
    addStereo(b, bells(notes.map((n, i) => [n, i * 0.065, 0.26, -0.6 + i * 0.24]), 2.6, { index: 1.6, tau: 0.7 }), 0, 1);
    addStereo(b, pad(["D4", "A4", "E5"], 0.9, { attack: 0.25, release: 1, cutoff: 2200 }), 0, 0.3);
    return silenceTo(reverb(b, HALL), 3.0);
  } },
  "sting-reveal": { cat: "sting", hit: 0.85, desc: "3.6 s reveal: reverse swell sucks into impact + chord at 0.85 s.", make: () => {
    const b = stereo(4.8);
    addStereo(b, revSwell(0.85, { note: "A4" }), 0, 0.8);
    addMono(b, kick(1.2, { f0: 150, f1: 38, atau: 0.4 }), 0.85, 0.85);
    addStereo(b, strum(["D3", "A3", "D4", "E4", "G#4", "C#5"], 3.4, { gap: 0.01, gain: 0.3, bright: 0.6 }), 0.85, 1);
    addStereo(b, bells([["A5", 0.85, 0.28, 0], ["E6", 0.85 + BEAT, 0.14, 0.3]], 4.8, { index: 1.8, tau: 1 }), 0, 1);
    addStereo(b, pad(["D3", "A3", "E4", "G#4"], 2.4, { attack: 0.3, release: 1.3, cutoff: 1500 }), 0.85, 0.45);
    return silenceTo(reverb(b, HALL), 5.0);
  } },
  "sting-tension": { cat: "sting", hit: 0, desc: "3 s low pulsing question (B minor color, unresolved). Problem setups.", make: () => {
    const b = stereo(4.0), e = BEAT / 2;
    for (let i = 0; i < 6; i++) {
      const m = glide(0.4, () => noteHz(i % 2 ? "F#2" : "B1"), (t) => adExp(t, 0.004, 0.16), "saw"), lp = biquad("lp", 300 + i * 150, 1.2);
      filt(m, lp); addMono(b, m, i * e, 0.5, 0);
    }
    addStereo(b, pad(["B2", "F#3", "C#4"], 2.4, { attack: 0.8, release: 1.0, cutoff: 900 }), 0, 0.5);
    addStereo(b, bells([["C#6", BEAT * 2, 0.12, 0.3]], 4.0, { index: 2.4, tau: 0.8 }), 0, 1);
    return silenceTo(reverb(b, { ...HALL, wet: 0.22 }), 4.2);
  } },
  "sting-button": { cat: "sting", hit: 0.42, desc: "2.4 s end button: A → D cadence; the D lands at 0.42 s. Clip endings.", make: () => {
    const b = stereo(3.8);
    addStereo(b, strum(["A3", "C#4", "E4"], 0.6, { gain: 0.24, gap: 0.012 }), 0, 1);
    addStereo(b, strum(["D3", "A3", "D4", "F#4", "A4"], 2.8, { gain: 0.34, gap: 0.012 }), 0.42, 1);
    addMono(b, kick(0.6, { f0: 100, f1: 44, atau: 0.2 }), 0.42, 0.5);
    addStereo(b, bells([["D6", 0.42, 0.3, 0]], 3.8, { index: 1.4, tau: 1 }), 0, 1);
    return silenceTo(reverb(b, HALL), 4.0);
  } },
  "sting-transition": { cat: "sting", hit: 0.34, desc: "1.6 s seam: whoosh into a light chord stab at 0.34 s.", make: () => {
    const b = stereo(2.6);
    addStereo(b, whoosh(0.5, { peakAt: 0.34, fA: 500, fB: 3000, seed: 71 }), 0, 0.6);
    addStereo(b, strum(["E4", "G#4", "C#5"], 1.6, { gain: 0.24, gap: 0.008, bright: 0.65 }), 0.34, 1);
    addStereo(b, bells([["G#6", 0.34, 0.14, 0.3]], 2.6, { index: 1.4, tau: 0.6 }), 0, 1);
    return silenceTo(reverb(b, HALL), 2.8);
  } },
  // ---- variant groups: never the same swish or pop twice in a row (cue "sfx": "swish" / "pop") --------
  "swish-1": { cat: "whoosh", hit: "peak", desc: "Swish 1 of 5. Use via the variant group: swish.", make: () => roomy(whoosh(0.55, { peakAt: 0.28, fA: 520, fB: 3000, seed: 41 })) },
  "swish-2": { cat: "whoosh", hit: "peak", desc: "Swish 2 of 5 (brighter, quicker).", make: () => roomy(whoosh(0.46, { peakAt: 0.22, fA: 640, fB: 3800, q: 1.05, panA: -0.5, panB: 0.6, seed: 42 })) },
  "swish-3": { cat: "whoosh", hit: "peak", desc: "Swish 3 of 5 (darker, longer).", make: () => roomy(whoosh(0.64, { peakAt: 0.36, fA: 380, fB: 2300, q: 0.85, panA: -0.8, panB: 0.5, seed: 43 })) },
  "swish-4": { cat: "whoosh", hit: "peak", desc: "Swish 4 of 5 (airy, right-leaning).", make: () => roomy(whoosh(0.5, { peakAt: 0.24, fA: 720, fB: 4300, q: 1.15, panA: -0.3, panB: 0.85, seed: 44, lp: 7800 })) },
  "swish-5": { cat: "whoosh", hit: "peak", desc: "Swish 5 of 5 (soft, rounded).", make: () => roomy(whoosh(0.58, { peakAt: 0.3, fA: 460, fB: 2700, q: 0.9, panA: -0.6, panB: 0.4, seed: 45, lp: 6000 })) },
  "pop-1": { cat: "pop", hit: "onset", desc: "Pop 1 of 5. Use via the variant group: pop.", make: () => popV(270, 690, 0.034, 51) },
  "pop-2": { cat: "pop", hit: "onset", desc: "Pop 2 of 5 (higher, tighter).", make: () => popV(360, 860, 0.027, 52) },
  "pop-3": { cat: "pop", hit: "onset", desc: "Pop 3 of 5 (lower, rounder).", make: () => popV(200, 560, 0.042, 53) },
  "pop-4": { cat: "pop", hit: "onset", desc: "Pop 4 of 5 (bright click on top).", make: () => popV(300, 780, 0.031, 54, 2600) },
  "pop-5": { cat: "pop", hit: "onset", desc: "Pop 5 of 5 (soft, short).", make: () => popV(330, 720, 0.024, 55, 1400) },
  // ---- beds (long, quiet underscores; mix with --bed=<id>) ------------------------------------
  "bed-lydian-60": { cat: "ambience", hit: 0, desc: "60 s music bed in D Lydian: pad chords every 2 bars + soft pluck eighths. Promo underscore; mix with --bed.", make: () => {
    const dur = 60, bar = 4 * BEAT, b = stereo(dur + 2);
    const chords = [["D3", "A3", "C#4", "E4", "F#4"], ["B2", "F#3", "A3", "C#4", "D4"], ["E3", "B3", "D4", "G#4"], ["F#3", "A3", "C#4", "E4"]];
    const arps = [["D4", "F#4", "A4", "C#5"], ["B3", "D4", "F#4", "A4"], ["E4", "G#4", "B4", "D5"], ["F#4", "A4", "C#5", "E5"]];
    for (let i = 0, t0 = 0; t0 < dur; i++, t0 += 2 * bar) {
      const k = i % 4;
      addStereo(b, pad(chords[k], 2 * bar, { attack: 1.2, release: 1.6, cutoff: 1300 }), t0, 0.5);
      for (let e = 0; e < 16 && t0 + e * BEAT / 2 < dur; e++) {
        addMono(b, pluck(noteHz(arps[k][e % 4]), 0.7, { bright: 0.35, decay: 0.993, seed: 60 + e }), t0 + e * BEAT / 2, e % 4 === 0 ? 0.16 : 0.1, e % 2 ? 0.35 : -0.35);
      }
    }
    return reverb(b, { ...ROOM, wet: 0.24, tail: 1.4 });
  } },
};

/** Variant groups: a cue can name the group; mix.mjs picks one per cue (no machine-gun repetition). */
export const VARIANTS = {
  key: ["key-1", "key-2", "key-3", "key-4", "key-5", "key-6"],
  swish: ["swish-1", "swish-2", "swish-3", "swish-4", "swish-5"],
  pop: ["pop-1", "pop-2", "pop-3", "pop-4", "pop-5"],
};
