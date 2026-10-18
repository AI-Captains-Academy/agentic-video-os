// dsp.mjs — a small, dependency-free synthesis + audio toolkit (48 kHz stereo Float32).
// Used to synthesize the local half of the sound library (UI ticks, whooshes,
// musical stings) and by mix.mjs to place cues sample-accurately.
//
// Deterministic: all randomness is seeded, so a re-run produces byte-identical files.

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

export const SR = 48000;
export const TAU = Math.PI * 2;

// ---------- buffers -------------------------------------------------------------------
export const stereo = (sec) => { const n = Math.max(1, Math.ceil(sec * SR)); return { L: new Float32Array(n), R: new Float32Array(n) }; };
export const mono = (sec) => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
export const lenSec = (b) => b.L.length / SR;
export const dbToGain = (db) => Math.pow(10, db / 20);
export const gainToDb = (g) => 20 * Math.log10(Math.max(1e-9, g));

/** Seeded RNG (mulberry32). */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Add a mono signal into a stereo buffer at time `at` (s) with gain and equal-power pan (-1..1). */
export function addMono(dst, src, at = 0, gain = 1, pan = 0) {
  const o = Math.round(at * SR), a = (pan + 1) * Math.PI / 4, gl = Math.cos(a) * gain * Math.SQRT2, gr = Math.sin(a) * gain * Math.SQRT2;
  for (let i = 0; i < src.length; i++) { const j = o + i; if (j < 0 || j >= dst.L.length) continue; dst.L[j] += src[i] * gl; dst.R[j] += src[i] * gr; }
  return dst;
}
/** Add a stereo buffer into another at time `at`. */
export function addStereo(dst, src, at = 0, gain = 1) {
  const o = Math.round(at * SR);
  for (let i = 0; i < src.L.length; i++) { const j = o + i; if (j < 0 || j >= dst.L.length) continue; dst.L[j] += src.L[i] * gain; dst.R[j] += src.R[i] * gain; }
  return dst;
}
export function peak(b) { let p = 0; for (const ch of [b.L, b.R]) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > p) p = v; } return p; }
export function scale(b, g) { for (const ch of [b.L, b.R]) for (let i = 0; i < ch.length; i++) ch[i] *= g; return b; }
export function normalizePeak(b, db = -1) { const p = peak(b); return p > 0 ? scale(b, dbToGain(db) / p) : b; }
/** Max RMS over sliding windows (dBFS) — a robust loudness proxy for short sounds. */
export function maxRmsDb(b, win = 0.05) {
  const n = Math.max(1, Math.round(win * SR)), L = b.L, R = b.R;
  let acc = 0, best = 0;
  for (let i = 0; i < L.length; i++) {
    acc += (L[i] * L[i] + R[i] * R[i]) / 2;
    if (i >= n) acc -= (L[i - n] * L[i - n] + R[i - n] * R[i - n]) / 2;
    if (i >= n - 1 && acc > best) best = acc;
  }
  return gainToDb(Math.sqrt(best / n));
}
/** Short fades to kill clicks at the edges. */
export function edgeFade(b, inMs = 1, outMs = 8) {
  const ni = Math.round(inMs * SR / 1000), no = Math.round(outMs * SR / 1000), n = b.L.length;
  for (const ch of [b.L, b.R]) {
    for (let i = 0; i < Math.min(ni, n); i++) ch[i] *= i / ni;
    for (let i = 0; i < Math.min(no, n); i++) ch[n - 1 - i] *= i / no;
  }
  return b;
}
/** Remove DC offset (one-pole high-pass at ~10 Hz). */
export function dcBlock(b) {
  for (const ch of [b.L, b.R]) { let x1 = 0, y1 = 0; const R = 0.9987; for (let i = 0; i < ch.length; i++) { const y = ch[i] - x1 + R * y1; x1 = ch[i]; y1 = y; ch[i] = y; } }
  return b;
}
/** Trim trailing near-silence (below db), keeping a short release. */
export function trimTail(b, db = -66, keepMs = 30) {
  const th = dbToGain(db); let last = 0;
  for (let i = b.L.length - 1; i >= 0; i--) if (Math.abs(b.L[i]) > th || Math.abs(b.R[i]) > th) { last = i; break; }
  const n = Math.min(b.L.length, last + Math.round(keepMs * SR / 1000));
  return edgeFade({ L: b.L.slice(0, n), R: b.R.slice(0, n) }, 0, Math.min(keepMs, 25));
}
/** Cut `sec` from the start (keeping pre-roll handled by caller). */
export const sliceFrom = (b, sec) => { const o = Math.max(0, Math.round(sec * SR)); return { L: b.L.slice(o), R: b.R.slice(o) }; };
export const reverse = (b) => ({ L: b.L.slice().reverse(), R: b.R.slice().reverse() });

// ---------- envelopes -----------------------------------------------------------------
/** Attack-decay with exponential decay: 0 → 1 over `a` s, then e^{-(t-a)/tau}. */
export const adExp = (t, a, tau) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / tau));
/** ADSR (linear segments). */
export function adsr(t, a, d, s, r, dur) {
  if (t < 0) return 0;
  let v = t < a ? t / a : t < a + d ? 1 - (1 - s) * ((t - a) / d) : s;
  if (t > dur) v *= Math.max(0, 1 - (t - dur) / r);
  return v;
}
export const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// ---------- oscillators (phase-accumulating; freq may change every sample) -------------
export function osc(type = "sine") {
  let ph = 0;
  const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
  return (f) => {
    const dt = f / SR; ph += dt; if (ph >= 1) ph -= Math.floor(ph);
    switch (type) {
      case "sine": return Math.sin(ph * TAU);
      case "tri": return 1 - 4 * Math.abs(ph - 0.5);
      case "saw": return 2 * ph - 1 - blep(ph, dt);
      case "square": { let v = ph < 0.5 ? 1 : -1; v += blep(ph, dt); v -= blep((ph + 0.5) % 1, dt); return v; }
    }
    return 0;
  };
}
/** Seeded white noise source. */
export const noise = (seed = 1) => { const r = rng(seed); return () => r() * 2 - 1; };

// ---------- filters -------------------------------------------------------------------
/** RBJ biquad with settable params. type: lp | hp | bp | peak | notch. */
export function biquad(type = "lp", f = 1000, q = 0.707, gainDb = 0) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (ff, qq = q, gg = gainDb) => {
    ff = Math.max(10, Math.min(SR * 0.45, ff));
    const w = TAU * ff / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * qq), A = Math.pow(10, gg / 40);
    let B0, B1, B2, A0, A1, A2;
    if (type === "lp") { B0 = (1 - c) / 2; B1 = 1 - c; B2 = (1 - c) / 2; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === "hp") { B0 = (1 + c) / 2; B1 = -(1 + c); B2 = (1 + c) / 2; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === "bp") { B0 = al; B1 = 0; B2 = -al; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else if (type === "notch") { B0 = 1; B1 = -2 * c; B2 = 1; A0 = 1 + al; A1 = -2 * c; A2 = 1 - al; }
    else { B0 = 1 + al * A; B1 = -2 * c; B2 = 1 - al * A; A0 = 1 + al / A; A1 = -2 * c; A2 = 1 - al / A; }
    b0 = B0 / A0; b1 = B1 / A0; b2 = B2 / A0; a1 = A1 / A0; a2 = A2 / A0;
  };
  set(f, q, gainDb);
  const run = (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  run.set = set;
  return run;
}
/** Apply a filter (or chain) to a mono array in place. */
export function filt(m, ...fs) { for (let i = 0; i < m.length; i++) { let v = m[i]; for (const f of fs) v = f(v); m[i] = v; } return m; }
export function filtStereo(b, mk) { const l = mk(), r = mk(); filt(b.L, l); filt(b.R, r); return b; }

// ---------- reverb (Freeverb, stereo) -------------------------------------------------
export function reverb(b, o = {}) {
  const room = o.room ?? 0.78, damp = o.damp ?? 0.35, wet = o.wet ?? 0.25, dry = o.dry ?? 1, width = o.width ?? 1, tail = o.tail ?? 1.6, pre = o.pre ?? 0.012;
  const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], apT = [556, 441, 341, 225], sp = 23, k = SR / 44100;
  const n = b.L.length + Math.round(tail * SR), out = { L: new Float32Array(n), R: new Float32Array(n) };
  const preN = Math.round(pre * SR);
  const mkComb = (len) => { const buf = new Float32Array(Math.round(len * k)); let i = 0, fs = 0; return (x) => { const y = buf[i]; fs = y * (1 - damp) + fs * damp; buf[i] = x + fs * room; i = (i + 1) % buf.length; return y; }; };
  const mkAp = (len) => { const buf = new Float32Array(Math.round(len * k)); let i = 0; return (x) => { const bo = buf[i]; const y = -x + bo; buf[i] = x + bo * 0.5; i = (i + 1) % buf.length; return y; }; };
  const cl = combT.map((t) => mkComb(t)), cr = combT.map((t) => mkComb(t + sp)), al = apT.map((t) => mkAp(t)), ar = apT.map((t) => mkAp(t + sp));
  const w1 = wet * (width / 2 + 0.5), w2 = wet * ((1 - width) / 2);
  for (let i = 0; i < n; i++) {
    const j = i - preN, xi = j >= 0 && j < b.L.length ? (b.L[j] + b.R[j]) * 0.015 : 0;
    let l = 0, r = 0;
    for (const c of cl) l += c(xi);
    for (const c of cr) r += c(xi);
    for (const a of al) l = a(l);
    for (const a of ar) r = a(r);
    const dl = i < b.L.length ? b.L[i] : 0, dr = i < b.R.length ? b.R[i] : 0;
    out.L[i] = dl * dry + l * w1 + r * w2;
    out.R[i] = dr * dry + r * w1 + l * w2;
  }
  return out;
}

/** Stereo ping-pong delay. */
export function pingpong(b, time = 0.18, fb = 0.35, mix = 0.25, tail = 1) {
  const d = Math.round(time * SR), n = b.L.length + Math.round(tail * SR), out = { L: new Float32Array(n), R: new Float32Array(n) };
  const bl = new Float32Array(d), br = new Float32Array(d); let p = 0;
  for (let i = 0; i < n; i++) {
    const xl = i < b.L.length ? b.L[i] : 0, xr = i < b.R.length ? b.R[i] : 0;
    const yl = bl[p], yr = br[p];
    bl[p] = (xl + xr) * 0.5 + yr * fb; br[p] = yl * fb; p = (p + 1) % d;
    out.L[i] = xl + yl * mix; out.R[i] = xr + yr * mix;
  }
  return out;
}

// ---------- instruments ---------------------------------------------------------------
export const noteHz = (n) => { // "D4", "F#5", "Bb3" or midi number
  if (typeof n === "number") return 440 * Math.pow(2, (n - 69) / 12);
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); if (!m) throw new Error("bad note " + n);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * Math.pow(2, (base + 12 * (+m[3] + 1) - 69) / 12);
};

/** Karplus-Strong pluck (mono). bright 0..1, decay seconds-ish. */
export function pluck(f, dur = 1.5, o = {}) {
  const out = mono(dur), N = SR / f, len = Math.ceil(N) + 2, buf = new Float32Array(len), r = rng(o.seed ?? 7);
  const bright = o.bright ?? 0.55, decay = o.decay ?? 0.996;
  // excitation: noise burst lowpassed by brightness
  let lp = 0;
  for (let i = 0; i < len; i++) { const x = r() * 2 - 1; lp += (x - lp) * (0.15 + bright * 0.8); buf[i] = lp; }
  let w = 0;
  for (let i = 0; i < out.length; i++) {
    const rp = (w - N + len * 4) % len, i0 = Math.floor(rp), fr = rp - i0, i1 = (i0 + 1) % len;
    const y = buf[i0] * (1 - fr) + buf[i1] * fr;
    const prev = buf[(i0 - 1 + len) % len] * (1 - fr) + buf[i0] * fr;
    buf[w % len] = decay * (0.5 * (y + prev) * (0.5 + bright * 0.5) + y * (0.5 - bright * 0.5));
    out[i] = y; w++;
  }
  const a = Math.round(0.002 * SR); for (let i = 0; i < a; i++) out[i] *= i / a;
  return out;
}
/** FM bell (mono). */
export function bell(f, dur = 2, o = {}) {
  const out = mono(dur), ratio = o.ratio ?? 3.5, idx = o.index ?? 4, tau = o.tau ?? 0.6, itau = o.itau ?? 0.25;
  let pc = 0, pm = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR; pm += f * ratio / SR; pc += f / SR;
    const I = idx * Math.exp(-t / itau);
    out[i] = Math.sin(TAU * pc + I * Math.sin(TAU * pm)) * adExp(t, 0.002, tau);
  }
  return out;
}
/** Warm pad: 3 detuned band-limited saws per note through a slow low-pass. */
export function pad(notes, dur = 3, o = {}) {
  const out = stereo(dur + (o.release ?? 1)), cutoff = o.cutoff ?? 1600, att = o.attack ?? 0.6, rel = o.release ?? 1, total = dur + rel;
  notes.forEach((nt, k) => {
    const f = noteHz(nt);
    [-1, 0, 1].forEach((d, j) => {
      const os = osc("saw"), det = 1 + d * (o.detune ?? 0.006), lpf = biquad("lp", cutoff, 0.7), m = mono(total);
      for (let i = 0; i < m.length; i++) { const t = i / SR; lpf.set(cutoff * (0.6 + 0.4 * smooth(t / (att * 2)))); m[i] = lpf(os(f * det)) * adsr(t, att, 0.4, 0.8, rel, dur) * 0.18; }
      addMono(out, m, 0, 1, d * 0.6 * (k % 2 ? -1 : 1));
    });
  });
  return out;
}
/** Sub kick / impact body: sine with pitch drop. */
export function kick(dur = 0.6, o = {}) {
  const out = mono(dur), f0 = o.f0 ?? 140, f1 = o.f1 ?? 45, pt = o.ptau ?? 0.045, at = o.atau ?? 0.22, s = osc("sine");
  for (let i = 0; i < out.length; i++) { const t = i / SR; out[i] = s(f1 + (f0 - f1) * Math.exp(-t / pt)) * adExp(t, 0.0015, at); }
  return out;
}
/** Filtered noise burst (mono). */
export function burst(dur, o = {}) {
  const out = mono(dur), nz = noise(o.seed ?? 3), f = biquad(o.type ?? "bp", o.f ?? 3000, o.q ?? 1);
  for (let i = 0; i < out.length; i++) { const t = i / SR; out[i] = f(nz()) * adExp(t, o.a ?? 0.0008, o.tau ?? 0.01); }
  return out;
}
/** Pitch-gliding tone (mono): freq(t) given, with amp env fn. */
export function glide(dur, freqFn, ampFn, type = "sine") {
  const out = mono(dur), s = osc(type);
  for (let i = 0; i < out.length; i++) { const t = i / SR; out[i] = s(freqFn(t)) * ampFn(t); }
  return out;
}

// ---------- WAV IO --------------------------------------------------------------------
export function writeWav(path, b, bits = 24) {
  const n = b.L.length, ch = 2, bps = bits / 8, data = Buffer.alloc(n * ch * bps);
  let o = 0;
  for (let i = 0; i < n; i++) for (const c of [b.L, b.R]) {
    const v = Math.max(-1, Math.min(1, c[i]));
    if (bits === 16) { data.writeInt16LE(Math.round(v * 32767), o); }
    else { const x = Math.round(v * 8388607); data.writeIntLE(x, o, 3); }
    o += bps;
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * ch * bps, 28); h.writeUInt16LE(ch * bps, 32); h.writeUInt16LE(bits, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}
/** Decode ANY audio file to 48 kHz stereo float via ffmpeg. */
export function readAudio(path) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", path, "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg decode failed for ${path}: ${r.stderr}`);
  const f = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
  const n = f.length / 2, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = f[2 * i]; R[i] = f[2 * i + 1]; }
  return { L, R };
}
/** Resample by playback rate (linear interpolation). rate 2 = twice as fast, octave up. */
export function rateShift(b, rate) {
  if (rate === 1) return b;
  const n = Math.floor(b.L.length / rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * rate, i0 = Math.floor(p), fr = p - i0, i1 = Math.min(b.L.length - 1, i0 + 1); L[i] = b.L[i0] * (1 - fr) + b.L[i1] * fr; R[i] = b.R[i0] * (1 - fr) + b.R[i1] * fr; }
  return { L, R };
}

// ---------- analysis ------------------------------------------------------------------
/** RMS envelope in `win`-second hops (mono-summed). */
export function envelope(b, win = 0.005) {
  const n = Math.max(1, Math.round(win * SR)), m = Math.floor(b.L.length / n), e = new Float32Array(m);
  for (let k = 0; k < m; k++) { let s = 0; for (let i = k * n; i < (k + 1) * n; i++) { const v = (b.L[i] + b.R[i]) * 0.5; s += v * v; } e[k] = Math.sqrt(s / n); }
  return { e, win };
}
/** Hit point (seconds): "onset" = first strong attack, "peak" = loudest moment. */
export function hitPoint(b, mode = "onset") {
  const { e, win } = envelope(b, 0.004);
  let mx = 0, mi = 0; for (let i = 0; i < e.length; i++) if (e[i] > mx) { mx = e[i]; mi = i; }
  if (mode === "peak") return mi * win;
  for (let i = 0; i < e.length; i++) if (e[i] > mx * 0.3) return Math.max(0, (i - 1) * win);
  return 0;
}
/** First sample above threshold (leading-silence detection). */
export function firstSound(b, db = -50) { const th = dbToGain(db); for (let i = 0; i < b.L.length; i++) if (Math.abs(b.L[i]) > th || Math.abs(b.R[i]) > th) return i / SR; return 0; }

/** Integrated loudness + true peak via ffmpeg ebur128 (for mixes, not one-shots). */
export function loudness(path) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const s = r.stderr || "";
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(s.slice(s.lastIndexOf("Summary")))?.[1];
  const TP = /Peak:\s+(-?[\d.]+) dBFS/.exec(s.slice(s.lastIndexOf("Summary")))?.[1];
  return { lufs: I ? +I : null, truePeak: TP ? +TP : null };
}

export const which = (cmd) => { try { execFileSync("which", [cmd], { stdio: "ignore" }); return true; } catch { return false; } };
export const readJSON = (p) => JSON.parse(readFileSync(p, "utf8"));
