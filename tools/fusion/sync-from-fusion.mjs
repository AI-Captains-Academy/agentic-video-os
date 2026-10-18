// M5: read a placed shot's beat controls back from the timeline and move its SFX to match.
//
//   node tools/fusion/sync-from-fusion.mjs <placement.json> (--comp <exported.comp> | --values <values.json>)
//        [--item-start N] [--comp-start C] [--item-dur D] [--dry]
//
// - placement.json: from place-shot.mjs (or the previous sync run). It names the report, the beat sheet, the rev and
//   the SFX file now on A<track>.
// - --comp: the item's comp as Resolve exports it (timeline_item_fusion export_comp). The Ctl hub holds the current
//   value of every beat control (an input equal to its default is left out of the file: the default is used).
//   --values: {"controls": {"ThumbTickDrawAt": 160, ...}} from fusion_comp get_input on "Ctl" instead.
// - --item-start / --item-dur: where the carrier item is NOW (record frame relative to the timeline start, duration).
//   --comp-start: the comp frame on the item's first frame (COMPN_RenderStart; read from RenderRange in --comp).
//   Comp frame 0 lands on item-start − comp-start. Default: the placement. (Not the left offset: see below.)
//
// What it does (Hard Rule 2: the beat sheet times the sound, never the ear):
//   1. inverts the report's beat table: a control with one cue ("At", a life "In"/"Out") gives that cue's shift
//      (value − default) / delta; a control driven by two cues (a ramp "Dur") then gives the cue that is still
//      unknown (the end cue, if the start did not move). Disagreeing controls of one cue are reported as conflicts
//      ("At"/"In" win).
//   2. writes beats.<next rev>.json with the moved cues (cue "src.moved" says which control moved it),
//   3. re-mixes (mix.mjs) + sync-checks the new sheet and writes <shot>.<next rev>.sfx-15dB.wav,
//   4. writes sync-<next rev>.json: the A<track> swap (delete the old SFX item, append the new file at the comp's
//      frame 0, head-trimmed like the carrier), the expected record frame of every cue, and "align": the other
//      controls of each moved cue, so the editor's one change can be carried to the whole beat (optional).
// Nothing in Resolve changes here. Apply the plan with execute (.claude/skills/edit-to-broll "Fusion Shots").
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { mixShot, root } from "./shot-sound.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const plPath = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && args[i - 1] !== "--dry"));
if (!plPath || (!opt("--comp") && !opt("--values"))) { console.error("usage: sync-from-fusion.mjs <placement.json> (--comp FILE | --values FILE) [--item-start N] [--comp-start C] [--item-dur D] [--dry]"); process.exit(2); }
const pl = JSON.parse(readFileSync(resolve(plPath), "utf8"));
const rep = JSON.parse(readFileSync(join(root, pl.report), "utf8"));
const beatsPath = join(root, pl.beats);
const sheet = JSON.parse(readFileSync(beatsPath, "utf8"));
const fps = rep.fps;

// ---- 1. current control values ----
/** The Ctl hub of an exported comp: { id: value } for every user control (explicit Input Value, else INP_Default). */
export function readCtl(text) {
  const at = text.search(/\n\s*Ctl = \w+ \{/);
  if (at < 0) throw new Error("no Ctl tool in the comp");
  const open = text.indexOf("{", at);
  let d = 0, end = open;
  for (let i = open; i < text.length; i++) { const c = text[i]; if (c === "{") d++; else if (c === "}" && --d === 0) { end = i; break; } }
  const body = text.slice(open, end);
  const block = (name) => { const i = body.search(new RegExp(`\\n\\s*${name} = (ordered\\(\\) )?\\{`)); if (i < 0) return ""; const o = body.indexOf("{", i); let k = 0; for (let j = o; j < body.length; j++) { if (body[j] === "{") k++; else if (body[j] === "}" && --k === 0) return body.slice(o + 1, j); } return ""; };
  const vals = {};
  const uc = block("UserControls");
  // Resolve writes this block one entry per line, or ALL on one line after the comp was opened on the Fusion page.
  for (const m of uc.matchAll(/(?:^|[\s,{])(\w+) = \{([^{}]*)\}/g)) { const dm = m[2].match(/INP_Default = (-?[\d.e+-]+)/); if (dm) vals[m[1]] = +dm[1]; }
  for (const m of block("Inputs").matchAll(/(\w+) = Input \{ Value = (-?[\d.e+-]+),? \}/g)) if (m[1] in vals) vals[m[1]] = +m[2];
  return vals;
}
const compText = opt("--comp") ? readFileSync(resolve(opt("--comp")), "utf8") : null;
const now = compText ? readCtl(compText) : JSON.parse(readFileSync(resolve(opt("--values")), "utf8")).controls;

// ---- 2. invert the beat table ----
const ctl = new Map(); // id -> { name, def, terms: Map(cue -> delta) }
const cueT = new Map();
const skipped = [];
const layerCtl = new Set(); // "<Layer>At" controls: every cue of the layer moves by the same shift (M6)
for (const b of rep.beatTable) {
  if (b.layer) for (const c of b.controls) layerCtl.add(c.id);
  if (b.span || !b.cue) { if (b.controls.length) skipped.push(b.ref); continue; }
  cueT.set(b.cue, b.cueT);
  for (const c of b.controls) {
    if (!ctl.has(c.id)) ctl.set(c.id, { name: c.name, def: c.default, terms: new Map() });
    const e = ctl.get(c.id);
    e.terms.set(b.cue, (e.terms.get(b.cue) ?? 0) + c.delta);
  }
}
const missing = [...ctl.keys()].filter((k) => !(k in now));
if (missing.length) { console.error(`the comp has no value for: ${missing.join(", ")} (wrong comp, or not a ${rep.name} item?)`); process.exit(1); }
const changed = [...ctl.keys()].filter((k) => Math.abs(now[k] - ctl.get(k).def) > 1e-6);
const prio = (id) => (/(At|In|Out)$/.test(id) ? 0 : 1);
const shift = new Map(), by = new Map(), conflicts = [], partial = [];
// pass A: one-cue controls
const obs = new Map();
for (const [id, e] of ctl) if (e.terms.size === 1 || layerCtl.has(id)) {
  for (const [cue, delta] of e.terms) (obs.get(cue) ?? obs.set(cue, []).get(cue)).push({ id, s: (now[id] - e.def) / delta });
}
for (const [cue, list] of obs) {
  const moved = list.filter((o) => Math.abs(o.s) > 1e-6).sort((a, b) => prio(a.id) - prio(b.id));
  if (!moved.length) { shift.set(cue, 0); continue; }
  const s = moved[0].s, dis = moved.filter((o) => Math.abs(o.s - s) > 1e-6);
  if (dis.length) conflicts.push(`${cue}: ${moved.map((o) => `${o.id} ${o.s > 0 ? "+" : ""}${o.s}`).join(", ")} disagree; using ${moved[0].id}`);
  const still = list.filter((o) => Math.abs(o.s) <= 1e-6).map((o) => o.id);
  if (still.length) partial.push(`${cue}: ${moved.map((o) => o.id).join(", ")} moved, ${still.join(", ")} did not (the sound follows the move; see "align")`);
  shift.set(cue, s); by.set(cue, moved.filter((o) => Math.abs(o.s - s) < 1e-6).map((o) => o.id));
}
// pass B: two-cue controls (ramp durations)
// Only a CHANGED duration moves a cue. An unchanged one whose cue moved by its own "At" is listed under "align".
for (const [id, e] of ctl) if (e.terms.size > 1 && !layerCtl.has(id) && changed.includes(id)) {
  let r = now[id] - e.def;
  const open = [];
  for (const [cue, delta] of e.terms) { if (shift.get(cue)) r -= delta * shift.get(cue); else open.push([cue, delta]); }
  if (Math.abs(r) < 1e-6) continue;
  const pick = open.sort((a, b) => b[1] - a[1])[0];
  if (!pick) { conflicts.push(`${id}: ${r > 0 ? "+" : ""}${r} frames that no free cue explains (its cues moved by their own controls)`); continue; }
  if (obs.has(pick[0])) conflicts.push(`${pick[0]}: moved by ${id} while ${obs.get(pick[0]).map((o) => o.id).join(", ")} stayed (see "align")`);
  shift.set(pick[0], r / pick[1]); by.set(pick[0], [id]);
}
// A cue's frame = its frame at BUILD time (the report) + its shift. A move is a difference from the CURRENT sheet
// (pl.beats), so a second run after an applied sync finds nothing, and a control set back moves the sound back.
const sheetF = new Map(sheet.cues.map((c) => [c.id, Math.round(c.t * fps)]));
const moves = [...shift].map(([cue, s]) => {
  if (Math.abs(s - Math.round(s)) > 1e-6) conflicts.push(`${cue}: shift ${s} is not a whole frame (rounded)`);
  const f1 = Math.round(cueT.get(cue) * fps) + Math.round(s), f0 = sheetF.get(cue) ?? f1;
  return { cue, from: f0, to: f1, frames: f1 - f0, by: by.get(cue) ?? ["(back to the build value)"] };
}).filter((m) => m.frames !== 0);
const align = [];
for (const [id, e] of ctl) {
  let want = e.def;
  if (layerCtl.has(id)) { const [[cue, delta]] = [...e.terms]; want += delta * Math.round(shift.get(cue) ?? 0); }
  else for (const [cue, delta] of e.terms) want += delta * Math.round(shift.get(cue) ?? 0);
  if (Math.abs(want - now[id]) > 1e-6) align.push({ id, name: e.name, from: now[id], to: want });
}

// ---- where comp frame 0 is now ----
// The comp frame on the item's FIRST frame is the comp's RenderRange start (measured M5): a head trim made in the UI
// after the import keeps comp frame 0 on source frame 0 (RenderRange { 24, 239 }), but a comp imported onto an item
// that was already trimmed starts at the item's first frame (RenderRange { 0, 119 }, GlobalRange { -24, … }). So do
// not use the item's left offset; use RenderRange (read from --comp, or --comp-start from get_comp_info
// COMPN_RenderStart).
const range = compText?.match(/RenderRange = \{ (-?\d+), (-?\d+) \}/);
const left = opt("--comp-start") != null ? +opt("--comp-start") : range ? +range[1] : +opt("--left-offset", 0);
if (opt("--left-offset") != null && range && +opt("--left-offset") !== left) console.log(`  note: left offset ${opt("--left-offset")} ≠ RenderRange start ${left}; using RenderRange`);
const itemStart = +opt("--item-start", pl.rec), itemDur = +opt("--item-dur", range ? +range[2] - +range[1] + 1 : pl.frames - left);
const rec0 = itemStart - left;

console.log(`${rep.name} ${pl.rev}: ${changed.length} control(s) differ from the build: ${changed.map((k) => `${k} ${ctl.get(k).def}→${now[k]}`).join(", ") || "none"}`);
for (const id of layerCtl) if (changed.includes(id)) console.log(`  layer: ${ctl.get(id).name} ${ctl.get(id).def} → ${now[id]} moves ${[...ctl.get(id).terms.keys()].join(", ")} together`);
for (const m of moves) console.log(`  move ${m.cue}: f${m.from} → f${m.to} (${m.frames > 0 ? "+" : ""}${m.frames}) by ${m.by.join(", ")}`);
for (const c of conflicts) console.log("  conflict: " + c);
for (const c of partial) console.log("  partial: " + c);
for (const s of skipped) console.log("  skipped span " + s);
if (rec0 !== pl.rec) console.log(`  the item moved: comp frame 0 is now at rec ${rec0} (was ${pl.rec})`);
// The SFX item must cover exactly the carrier's span: a trim or a slide of the carrier re-cuts the SFX (same file).
const sfxEnd = pl.sfx.record_frame + pl.sfx.end_frame - pl.sfx.start_frame;
const recut = itemStart !== pl.sfx.record_frame || itemStart + itemDur !== sfxEnd;
if (recut && !moves.length) console.log(`  the carrier is now rec ${itemStart}..${itemStart + itemDur} (the SFX is ${pl.sfx.record_frame}..${sfxEnd}): re-cut the SFX, no re-mix`);
if (!moves.length && !recut) { console.log("  nothing to move"); process.exit(0); }

// ---- 3. new beats + mix ----
const n = +(String(pl.rev).replace(/\D/g, "") || 1) + 1, rev = `r${n}`;
const dir = dirname(beatsPath);
const mv = new Map(moves.map((m) => [m.cue, m]));
const next = { ...sheet, cues: sheet.cues.map((c) => {
  const m = mv.get(c.id);
  return m ? { ...c, t: +(m.to / fps).toFixed(6), src: { ...(c.src ?? {}), moved: { from: c.t, frames: m.frames, by: m.by, rev } } } : c;
}) };
const nextBeats = join(dir, `beats.${rev}.json`);
if (args.includes("--dry")) { console.log(`  --dry: would write ${moves.length ? relative(root, nextBeats) : "a re-cut plan"}`); process.exit(0); }
let snd;
if (moves.length) {
  writeFileSync(nextBeats, JSON.stringify(next, null, 1));
  snd = mixShot(nextBeats, dir, `${rep.name}.${rev}`);
} else {
  writeFileSync(nextBeats, JSON.stringify(sheet, null, 1));
  const secs = pl.sfx.secs ?? (pl.frames / fps);
  snd = { edit: pl.sfx.file, secs, sync: pl.sync + " (unchanged file)", syncOk: true };
}
const sfxFrames = Math.round(snd.secs * fps);

// ---- 4. the A2 swap plan ----
const plan = {
  ...pl, rev, beats: relative(root, nextBeats), rec: rec0, prev: { rev: pl.rev, sfx: pl.sfx.file, rec: pl.sfx.record_frame },
  sfx: { file: snd.edit, secs: snd.secs, start_frame: left, end_frame: Math.min(sfxFrames, left + itemDur), record_frame: itemStart, track_index: pl.track, media_type: 2 },
  cueFrames: Object.fromEntries(next.cues.map((c) => [c.id, Math.round(c.t * fps)])),
  moves, conflicts, partial, align, sync: snd.sync,
};
plan.cueRec = Object.fromEntries(Object.entries(plan.cueFrames).map(([k, f]) => [k, rec0 + f]));
plan.a2 = { delete: { name: pl.sfx.file.split("/").pop(), record_frame: pl.sfx.record_frame, track_index: pl.track }, append: plan.sfx };
const out = join(dir, `sync-${rev}.json`);
writeFileSync(out, JSON.stringify(plan, null, 1));
console.log(`  beats → ${relative(root, nextBeats)}`);
console.log(`  sync (mix): ${snd.sync}${snd.syncOk ? "" : "  ✗ read " + snd.report}`);
console.log(`  A${pl.track}: delete ${plan.a2.delete.name} @ ${plan.a2.delete.record_frame} → append ${snd.edit.split("/").pop()} ${plan.sfx.start_frame}..${plan.sfx.end_frame} @ ${plan.sfx.record_frame}`);
if (align.length) console.log(`  align (optional, set on the group): ${align.map((a) => `${a.id} ${a.from}→${a.to}`).join(", ")}`);
console.log(`  -> ${relative(root, out)}`);
if (!snd.syncOk) process.exit(1);
