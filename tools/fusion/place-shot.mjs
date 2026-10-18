// M5: plan one built Fusion shot onto an edit — the carrier on V<track>, the comp import, and its mixed SFX on A<track>.
//
//   node tools/fusion/place-shot.mjs <report.json> --rec N [--track 2] [--rev r1] [--dir out/edit/<p>/fusion/<shot>]
//                                    [--carrier-frames 1800]
//
// - report.json: from build-comp.mjs. Its "beats" sheet must be in SHOT time (start 0): the per-shot sheet that
//   tools/edit/word_beats.py writes from the cut's word timings. The same sheet drives the comp and the sound.
// - --rec: record frame (relative to the timeline start) of comp frame 0.
// - Movie layers (M6): each layer's sound cues are written INTO the sheet as "<Layer>.<cue>" on comp frame
//   "<Layer> At" + the cue's layer frame (src.layer says so), so the one sheet times every sound. A layer with source
//   "item" makes its movie the timeline item (video.media) instead of the Fusion Clip carrier.
// Writes <dir>/placement.json and the SFX (<shot>.<rev>.mix.wav, stems, sync report, <shot>.<rev>.sfx-15dB.wav).
// Resolve steps (execute; see .claude/skills/edit-to-broll "Fusion Shots"): append the carrier (0..frames) and the
// SFX at rec, import_comp on the new item, capture one frame at a hit.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { mixShot, root } from "./shot-sound.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const repPath = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
if (!repPath || opt("--rec") == null) { console.error("usage: place-shot.mjs <report.json> --rec N [--track 2] [--rev r1] [--dir DIR]"); process.exit(2); }
const rep = JSON.parse(readFileSync(resolve(repPath), "utf8"));
if (!rep.beats) { console.error("the report has no beats sheet"); process.exit(2); }
if (rep.start) { console.error(`the shot starts at clip time ${rep.start}: build it with a SHOT-time sheet (start 0) so the WAV and the comp share frame 0`); process.exit(2); }
const beatsPath = join(root, rep.beats);
const sheet = JSON.parse(readFileSync(beatsPath, "utf8"));
const rev = opt("--rev", "r1"), track = +opt("--track", 2), rec = +opt("--rec");
const dir = resolve(opt("--dir", join(root, "out/edit/fusion", rep.name)));
const fps = rep.fps;
// A carrier holds its LAST source frame past its own length (measured M5: a 120-frame "Fusion Clip" on a 390-frame
// item rendered comp frame 119 from item frame 119 on). Use a carrier at least as long as the shot.
const carrier = +opt("--carrier-frames", 1800);
const itemLayer = (rep.layers ?? []).find((l) => l.source === "item");
if (itemLayer && (itemLayer.fileFrames ?? 0) < rep.frames) { console.error(`layer ${itemLayer.name}: the movie has ${itemLayer.fileFrames} frames, the shot ${rep.frames} (render-layer.mjs --frames ${rep.frames})`); process.exit(2); }
if (!itemLayer && rep.frames > carrier) { console.error(`the shot is ${rep.frames} frames, the carrier ${carrier}: make a longer carrier (docs/FUSION.md "The Placement Recipe")`); process.exit(2); }
if (Math.abs((sheet.fps ?? fps) - fps) > 1e-3) console.warn(`warn: sheet fps ${sheet.fps} ≠ comp fps ${fps}`);

// ---- layer cues → the sheet (idempotent: a cue of the same id is replaced) ----
const layerCues = (rep.layers ?? []).flatMap((L) => L.cues.map((c) => ({
  id: `${L.name}.${c.id}`, t: +(c.frame / fps).toFixed(6), ...(c.sfx ? { sfx: c.sfx } : {}), ...(c.sting ? { sting: c.sting } : {}),
  ...(c.gain != null ? { gain: c.gain } : {}), ...(c.pan != null ? { pan: c.pan } : {}), note: `${L.name}: ${c.note ?? c.id}`,
  src: { layer: L.name, layerCue: c.id, lf: c.lf, at: L.at, control: L.control, sheet: L.sheet },
})));
if (layerCues.length) {
  const ids = new Set(layerCues.map((c) => c.id));
  sheet.cues = [...sheet.cues.filter((c) => !ids.has(c.id)), ...layerCues].sort((a, b) => a.t - b.t);
  writeFileSync(beatsPath, JSON.stringify(sheet, null, 1));
  console.log(`  sheet: ${layerCues.length} layer cue(s) written into ${relative(root, beatsPath)}: ${layerCues.map((c) => `${c.id}@f${Math.round(c.t * fps)}`).join(" ")}`);
}
const snd = mixShot(beatsPath, dir, `${rep.name}.${rev}`);
const sfxFrames = Math.round(snd.secs * fps);
const cueFrames = Object.fromEntries(sheet.cues.map((c) => [c.id, Math.round(c.t * fps)]));
const plan = {
  shot: rep.name, rev, fps, frames: rep.frames, track, rec,
  report: relative(root, resolve(repPath)), comp: join(root, rep.comp), beats: relative(root, beatsPath),
  video: { start_frame: 0, end_frame: rep.frames, record_frame: rec, track_index: track, media_type: 1, ...(itemLayer ? { media: itemLayer.file, note: `the ${itemLayer.name} layer movie is the item (import it, then append it instead of the Fusion Clip carrier)` } : { carrier: true }) },
  layers: (rep.layers ?? []).map((L) => ({ name: L.name, control: L.control, at: L.at, source: L.source, file: L.file, cues: L.cues.map((c) => `${L.name}.${c.id}`) })),
  sfx: { file: snd.edit, secs: snd.secs, start_frame: 0, end_frame: Math.min(sfxFrames, rep.frames), record_frame: rec, track_index: track, media_type: 2 },
  cueFrames, cueRec: Object.fromEntries(Object.entries(cueFrames).map(([k, f]) => [k, rec + f])),
  sync: snd.sync,
};
writeFileSync(join(dir, "placement.json"), JSON.stringify(plan, null, 1));
console.log(`${rep.name} ${rev}: V${track}/A${track} rec ${rec} · ${rep.frames} frames · sfx ${snd.secs.toFixed(3)} s (${sfxFrames} f)`);
console.log(`  sync (mix): ${snd.sync}${snd.syncOk ? "" : "  ✗ read " + snd.report}`);
console.log(`  -> ${relative(root, join(dir, "placement.json"))}`);
if (!snd.syncOk) process.exit(1);
