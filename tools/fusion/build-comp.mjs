// M4 shot builder: one shot spec (JSON) → a finished, editable comp + a report + a HyperFrames preview.
//
//   node tools/fusion/build-comp.mjs <spec.json> [--out DIR] [--statics] [--beats FILE] [--name N] [--preview CLIP] [--no-preview]
//
// Writes (default DIR = out/fusion/shots):
//   <name>.comp           the comp (one group with published controls; import it on a timeline item)
//   <name>.report.json    published controls (id, name, default), warnings, the beat → frame table with the controls
//                         each beat drives, the lives, the ports, the offline check, the sample frames
//   <name>.preview.json   the resolved spec (what the HyperFrames preview draws)
//   <name>/static/f<NNN>.comp   with --statics: the known-good comps (ports baked at each sample frame, same lives)
// and regenerates hyperframes/clips/<CLIP>/ (default fusion-shots: every preview in DIR, one shot per segment).
//
// Spec format: kit/src/fusion/spec.ts. The offline check needs fengari: FENGARI=<dir with node_modules/fengari>.
// Exit code 1 when lintComp() reports a problem or the offline check fails.
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve, relative, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as BK from "../../kit/dist/bk.mjs";
import { checkComp, loadLua, runLua } from "./offline.mjs";
import { execFileSync } from "node:child_process";

const F = BK.fusion;
const root = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const specPath = args.find((a, i) => !a.startsWith("--") && !(i > 0 && ["--out", "--beats", "--domain", "--name", "--preview"].includes(args[i - 1])));
if (!specPath) { console.error("usage: node tools/fusion/build-comp.mjs <spec.json> [--out DIR] [--statics] [--beats FILE]"); process.exit(2); }
const outDir = resolve(opt("--out", join(root, "out/fusion/shots")));
mkdirSync(outDir, { recursive: true });

export function loadSpec(path, beatsOverride) {
  const spec = JSON.parse(readFileSync(path, "utf8"));
  let sheet, beatsFile;
  if (beatsOverride) beatsFile = resolve(beatsOverride);
  else if (typeof spec.beats === "string") beatsFile = resolve(dirname(path), spec.beats);
  if (beatsFile) sheet = JSON.parse(readFileSync(beatsFile, "utf8"));
  return { spec, sheet, beatsFile };
}

const { spec, sheet, beatsFile } = loadSpec(resolve(specPath), opt("--beats"));

// ---- movie layers (M6): fill frames / pivot / sound cues from the layer clip's beats.json, the movie length by ffprobe ----
const layerPaths = new Map(); // spec path of a layer element → its name
const layerNotes = [];
(function fill(els, base) {
  els.forEach((e, i) => {
    const path = `${base}[${i}]`;
    if (e.group) fill(e.group, `${path}.group`);
    if (e.layer == null) return;
    const clipDir = resolve(dirname(resolve(specPath)), e.layer);
    const ls = JSON.parse(readFileSync(existsSync(join(clipDir, "beats.json")) ? join(clipDir, "beats.json") : clipDir, "utf8"));
    if (Math.abs(ls.fps - spec.fps) > 1e-3) throw new Error(`layer ${e.name}: its sheet is ${ls.fps} fps, the shot ${spec.fps}`);
    e.name ??= "Layer";
    e.frames ??= ls.layer?.frames ?? Math.round(ls.duration * ls.fps);
    e.pivot ??= ls.layer?.baseline;
    e.cues = ls.cues.filter((c) => c.sfx || c.sting).map(({ id, t, sfx, sting, gain, pan, note }) => ({ id, t, sfx, sting, gain, pan, note }));
    e.sheet = relative(root, existsSync(join(clipDir, "beats.json")) ? join(clipDir, "beats.json") : clipDir);
    e.file = resolve(dirname(resolve(specPath)), e.file);
    if (existsSync(e.file)) e.fileFrames = +execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames", "-of", "csv=p=0", e.file], { encoding: "utf8" }).trim();
    else layerNotes.push(`layer ${e.name}: ${relative(root, e.file)} does not exist yet (tools/fusion/render-layer.mjs)`);
    layerPaths.set(path, e.name);
  });
})(spec.elements, "elements");
if (opt("--name")) spec.name = opt("--name");
const res = F.resolveSpec(spec, sheet);
const rs = res.spec, fps = rs.fps, N = rs.frames, name = rs.name;
const tree = F.shotTree(rs);
const bb = F.translate(tree, { frame: { duration: N } }).bbox;
const anchor = rs.anchor ?? [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
const domain = opt("--domain") != null ? Number(opt("--domain")) : rs.domain ?? false;
const build = (t, nm = name) => F.toFusion(t, { name: nm, duration: N, fps, motion: rs.motion, anchor, textNames: rs.textNames, domain });
const r = build(tree);
const warnings = [...new Set([...res.warnings, ...r.warnings])];

// ---- sample frames: 0, the last frame, and 2 / 8 frames after every beat inside the comp ----
const beatFrames = [...new Set(res.beats.filter((b) => !b.span).map((b) => b.frame))].filter((f) => f >= 0 && f < N);
const sample = rs.sample ?? [...new Set([0, N - 1, ...beatFrames.flatMap((f) => [f + 2, f + 8])].filter((f) => f >= 0 && f < N))].sort((a, b) => a - b);

// ---- beat → controls: move ONE beat use by one frame, rebuild, and diff the hub control defaults ----
const ctlOf = (fr) => Object.fromEntries(Object.entries(fr.group.tools.find((t) => t.name === "Ctl").userControls).map(([k, v]) => [k, v.default]));
const base = ctlOf(r);
const pubName = Object.fromEntries(r.group.published.filter((p) => p.name).map((p) => [p.id, p.name]));
const beats = res.beats.map((b, i) => {
  const moved = F.resolveSpec(spec, sheet, { shift: { use: i, frames: 1 } });
  const c = ctlOf(build(F.shotTree(moved.spec)));
  const controls = Object.keys(c).filter((k) => c[k] !== base[k]).map((k) => ({ id: k, name: pubName[k] ?? k, default: base[k], delta: +(c[k] - base[k]).toFixed(6) }));
  return { ...b, controls };
});
// A layer's `at` reference ANCHORS the layer (a rebuild moves it with that cue), but its "<Id>At" control moves the
// LAYER's own cues, not the anchor cue: keep those controls out of the inversion (sync-from-fusion).
for (const b of beats) {
  const lp = [...layerPaths].find(([p]) => b.path === `${p}.at`);
  if (lp) { b.anchor = lp[1]; b.anchorControls = b.controls; b.controls = []; }
}
// One row per layer sound cue: "<Layer>.<cue>" on comp frame At + its layer frame, driven by "<Id>At" (delta 1).
const layerRows = [];
for (const L of r.layers) {
  const path = [...layerPaths].find(([, n]) => n === L.name)?.[0] ?? "";
  for (const c of L.cues) {
    const lf = Math.round(c.t * fps), frame = L.at + lf;
    const warn = frame < 0 || frame > N - 1 ? `lands outside the comp (f${frame})` : undefined;
    if (warn) warnings.push(`layer ${L.name} cue ${c.id} ${warn}: that sound is cut`);
    layerRows.push({ ref: `layer ${L.name}`, path: `${path}.cues.${c.id}`, cue: `${L.name}.${c.id}`, cueT: +(frame / fps).toFixed(6), offset: 0, frame, layer: L.name, lf, warn,
      controls: [{ id: L.control, name: `${L.name} At`, default: L.at, delta: 1 }] });
  }
}
beats.push(...layerRows);
const unbound = beats.filter((b) => !b.controls.length && !b.anchor && !b.layer);
for (const b of unbound) warnings.push(`${b.path}: ${b.ref} drives no control (a baked recipe value or a seed only)`);

// ---- offline check (Lua VM) ----
let offline = { skipped: "fengari not found (set FENGARI=<dir with node_modules/fengari>)" };
if (loadLua()) {
  const c = checkComp({ F, group: r.group, jsAt: (f) => F.shotAt(rs, tree, f), sample, duration: N });
  offline = { ok: c.ok, worst: Object.fromEntries(Object.entries(c.worst).map(([k, v]) => [k, { v: +v.v.toFixed(4), f: v.f }])), fails: c.fails, miss: c.miss };
  // layers: SourceTime and the visibility Blend in Lua vs layerFrameAt(), at the samples and the layer's edge frames
  const ctl0 = Object.fromEntries(Object.entries(r.group.tools.find((t) => t.name === "Ctl").userControls).map(([k, v]) => [k, v.default]));
  const lfails = [];
  let lchecked = 0;
  for (const L of r.layers) {
    const ts = r.group.tools.find((t) => t.name === `${L.id}Ts`), mg = r.group.tools.find((t) => t.type === "Merge" && t.inputs.Foreground?.link?.op === `${L.id}Xf`);
    for (const f of new Set([...sample, L.at - 1, L.at, L.at + L.frames - 1, L.at + L.frames, 0, N - 1])) {
      const want = F.layerFrameAt(f, L.at, L.frames), st = runLua(ts.inputs.SourceTime.expr, f, ctl0, {}), bl = runLua(mg.inputs.Blend.expr, f, ctl0, {});
      lchecked++;
      if ((want == null) !== (bl === 0) || (want != null && st !== want)) lfails.push({ layer: L.name, f, want, sourceTime: st, blend: bl });
    }
  }
  offline.layers = { checked: lchecked, fails: lfails };
  if (lfails.length) offline.ok = false;
}

// ---- published controls with their defaults (texts: the Text+ string) ----
const toolBy = new Map(r.group.tools.map((t) => [t.name, t]));
const controls = r.group.published.filter((p) => p.name).map((p) => {
  let def = p.default;
  if (def == null) { const i = toolBy.get(p.op)?.inputs[p.src]; if (i && "value" in i) def = i.value; }
  return { id: p.id, name: p.name, default: def };
});

// ---- measurement regions: every top-level element's box (+ 24 px), for the parity check (m4-measure.py) ----
const regions = rs.elements.map((e, i) => {
  const n = F.specNode(e);
  if (!n) return null;
  const [x0, y0, x1, y1] = F.translate(n, { frame: { duration: N } }).bbox;
  const box = [Math.max(0, Math.floor(x0 - 24)), Math.max(0, Math.floor(y0 - 24)), Math.min(1920, Math.ceil(x1 + 24)), Math.min(1080, Math.ceil(y1 + 24))];
  return box[2] - box[0] > 4 && box[3] - box[1] > 4 ? { id: e.name ?? `${e.port ?? e.recipe ?? e.svg ?? "group"}${i}`, box } : null;
}).filter(Boolean);
regions.push({ id: "frame", box: [0, 0, 1920, 1080] });

writeFileSync(join(outDir, `${name}.comp`), r.comp);
const report = {
  name, spec: relative(root, resolve(specPath)), beats: beatsFile ? relative(root, beatsFile) : null, fps, frames: N, start: rs.start ?? 0,
  comp: relative(root, join(outDir, `${name}.comp`)), tools: r.group.tools.length, lint: r.lint, warnings,
  beatTable: beats.map((b) => ({ ref: b.ref, path: b.path, cue: b.cue, cueT: b.cueT, offset: b.offset, frame: b.frame, span: b.span, warn: b.warn, controls: b.controls, anchor: b.anchor, anchorControls: b.anchorControls, layer: b.layer, lf: b.lf })),
  controls, lives: r.lives.map((l) => ({ id: l.id, label: l.label, in: l.inCtl, out: l.outCtl, inFrame: l.inFrame, outFrame: l.outFrame, enter: l.opts.enter, idle: l.opts.idle, exit: l.opts.exit })),
  ports: r.ports.map((p) => ({ id: p.id, kind: p.kind, controls: p.controls })),
  layers: r.layers.map((L) => ({ ...L, file: L.file, cues: L.cues.map((c) => ({ ...c, lf: Math.round(c.t * fps), frame: L.at + Math.round(c.t * fps), shotId: `${L.name}.${c.id}` })) })),
  sample, offline, anchor, regions,
};
writeFileSync(join(outDir, `${name}.report.json`), JSON.stringify(report, null, 1));
writeFileSync(join(outDir, `${name}.preview.json`), JSON.stringify({ spec: rs, sample }));

// ---- known-good comps: the same drawing with the ports baked at each sample frame (same lives, same anchor) ----
if (flag("--statics")) {
  mkdirSync(join(outDir, name, "static"), { recursive: true });
  for (const f of sample) {
    const st = build(F.bakePorts(tree, f / fps, fps), `${name}S${f}`);
    if (st.lint.length) { console.error(`static f${f}: lint ${st.lint.join("; ")}`); process.exit(1); }
    writeFileSync(join(outDir, name, "static", `f${String(f).padStart(3, "0")}.comp`), st.comp);
  }
}

// ---- the HyperFrames preview clip: every shot in outDir, one per segment ----
if (!flag("--no-preview")) {
  const clip = join(root, "hyperframes/clips", opt("--preview", "fusion-shots"), "/");
  mkdirSync(clip, { recursive: true });
  const shots = readdirSync(outDir).filter((f) => f.endsWith(".preview.json")).sort().map((f) => JSON.parse(readFileSync(join(outDir, f), "utf8")));
  const seg = Math.ceil(Math.max(...shots.map((s) => s.spec.frames / s.spec.fps))) + 1;
  const dur = seg * shots.length;
  writeFileSync(clip + "shots.js", `// GENERATED by tools/fusion/build-comp.mjs — do not edit.\nwindow.M4 = ${JSON.stringify({ seg, shots: shots.map((s) => s.spec) })};\n`);
  const times = {};
  shots.forEach((s, i) => (times[s.spec.name] = { start: i * seg, at: s.sample.map((f) => +(i * seg + f / s.spec.fps + 2e-6).toFixed(6)) }));
  writeFileSync(clip + "times.json", JSON.stringify({ seg, shots: times }, null, 1));
  const tpl = readFileSync(join(root, "tools/fusion/fusion-shots.html"), "utf8").replaceAll("__DUR__", String(dur));
  writeFileSync(clip + "index.html", tpl);
  for (const l of ["assets", "lib"]) if (!existsSync(clip + l)) (await import("node:fs")).symlinkSync(`../../${l}`, clip + l);
}

console.log(`${name}: ${r.group.tools.length} tools, ${r.lives.length - 1} lives, ${r.ports.length} ports → ${relative(root, join(outDir, name + ".comp"))}`);
console.log(`  lint: ${r.lint.length ? r.lint.join("; ") : "clean"}`);
for (const w of warnings) console.log("  warn: " + w);
for (const L of r.layers) console.log(`  layer ${L.name}: ${L.source} (${L.tool}) · ${L.frames} frames${L.fileFrames ? ` in a ${L.fileFrames}-frame movie` : ""} · "${L.name} At" = f${L.at} · cues ${L.cues.map((c) => `${c.id}→f${L.at + Math.round(c.t * fps)}`).join(" ")} (not drawn in the HyperFrames preview)`);
for (const n of layerNotes) console.log("  note: " + n);
console.log("  beats: " + beats.map((b) => `${b.ref}→f${b.frame}${b.controls.length ? " [" + b.controls.map((c) => c.id).join(",") + "]" : ""}`).join("  "));
console.log("  sample: " + sample.join(","));
console.log(offline.skipped ? "  offline: skipped, " + offline.skipped : `  offline: ${offline.ok ? "ok" : "FAIL"}  ` + Object.entries(offline.worst).filter(([k]) => /pos|len|op|txt/.test(k)).map(([k, v]) => `${k} ${v.v}`).join(" · ") + (offline.layers?.checked ? ` · layers ${offline.layers.checked} frames, ${offline.layers.fails.length} fail` : ""));
if (offline.layers?.fails.length) for (const f of offline.layers.fails.slice(0, 6)) console.log("    layer " + JSON.stringify(f));
if (!offline.skipped && !offline.ok) { for (const f of offline.fails) console.log(`    over: ${f.k} ${f.v.toFixed(3)} @f${f.f} (${f.what})`); for (const m of offline.miss.slice(0, 6)) console.log("    " + m); }
process.exit(r.lint.length || (offline.ok === false) ? 1 : 0);
