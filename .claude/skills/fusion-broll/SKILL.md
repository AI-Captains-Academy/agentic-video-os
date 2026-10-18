---
name: fusion-broll
description: Build, place, sync and hand off a LIVE Fusion b-roll shot on a DaVinci Resolve timeline — editable published controls (labels, colours, position, beat frames) instead of a rendered MP4. Covers the shot spec, the per-shot beat sheet from the cut, build-comp, the preview, a character layer, place-shot, the Resolve steps (carrier or layer item, import_comp, capture), sync-from-fusion after an editor's change, the A2 swap, the timeline-render proof and the handoff package. Use when the user asks for "editable", "Fusion", "Resolve-native" or "live" b-roll, wants an editor to retime or reword a graphic shot in Resolve, or says an editor changed a beat on a Fusion shot.
---

# Fusion B-Roll

A Fusion shot is a `.comp` on a V2 timeline item. Each element is a group with published controls. The editor retimes or rewords it on the Fusion page. Nothing renders. The SFX stays an audio item on A2, made from the same beat sheet as the comp (Hard Rule 2).

This skill is the loop in order. The contract (tables, units, traps, measurements) is `docs/FUSION.md`. Read a section there only when a step names it.

## Fusion Or MP4?

| Use a Fusion shot when | Use an MP4 (`broll-director` + `edit-to-broll`) when |
| --- | --- |
| The editor must retime beats, change a label, or recolour after delivery | The shot is final, or nobody edits in Resolve |
| The shot is diagrams, chips, panels, bars, counters, marks, captions (kit recipes; 13 have live ports) | The shot needs clip paths, masks, filters, odometers, scan beams, or HTML layout (not translated: FUSION.md "The Emitter") |
| A mascot/character appears as one baked layer that moves as a block | Character acting must follow several separate shot cues |
| The edit plays at full speed on a render cache (see "Cost Notes") | The shot must play in real time with no cache |

The deliverable decision (2026-10-16): graphic b-roll for Fusion edits is Fusion only. QA uses timeline frame captures, not MP4 renders.

## Before You Start

- Stay in this workspace. Write `.comp` files to `out/fusion/<p>/`, shot files to `out/edit/<p>/fusion/<shot>/`, probes and renders to the session temp folder.
- Install fengari once per machine (the builder's offline Lua check): `mkdir -p "$TMPDIR/m2" && npm i fengari --prefix "$TMPDIR/m2"`. Without it the check says "skipped". Do not ship a shot with a skipped check.
- Resolve: never change the user's edit timeline. Work on a duplicate (step 7). Ask before a project switch. Save first. A project load can take 20 min.
- You need: the edit's word timings (`out/edit/<p>/edit_words.json`, from `tools/edit/transcribe_words.py`), the marker or record frame of the shot, and a design beat sheet for the shot (an existing clip's `beats.json`, or a new one: `node tools/beats.mjs` validates it).

## The Loop

### 1. Write The Shot Spec

`tools/fusion/shots/<shot>.json`. Format: FUSION.md "Shot Builder".

```json
{ "name": "S17_Ship", "fps": 23.976, "frames": 767, "start": 0,
  "beats": "../../../remotion/src/<project>/<clip>.beats.json",
  "background": { "house": { "seed": 17 } },
  "elements": [
    { "port": "monoChip", "name": "Pub", "x": 640, "y": 300, "label": "publishing" },
    { "name": "Panel", "life": { "at": "@header", "enter": "unfold", "idle": "card", "seed": 3 },
      "port": "checklistPanel", "x": 1000, "y": 340, "w": 820, "h": 440, "title": "The shipping question", "rows": [], "rule": "@header+0.2" },
    { "name": "Assist", "life": { "at": "@assisted-0.2", "enter": "rise", "idle": "float", "seed": 4 },
      "port": "checkRow", "x": 1060, "y": 600, "label": "AI assisted me", "mark": { "at": "@assisted", "dur": 0.35 } } ] }
```

- `"start": 0` always. The shot is placed so that comp frame 0 = shot time 0. `place-shot` refuses any other start.
- `frames` = the shot length in frames at 23.976 (`round(seconds × 24000 / 1001)`). It must fit the gap to the next V2 item (`gap_to_next` in `out/edit/<p>/shot_windows.md`).
- Prefer a **port** (`"port": kind`) for anything an editor may change: its label resizes the drawing and its beats are controls. Options, anchors and which options are beats: `docs/RECIPES.md` "Fusion Ports". Other recipes (`"recipe": name, "args": [...]`) are drawn baked.
- **Only beats animate.** A port's text and its looks (`glow`, `dim`) are fixed for the whole shot, and a `checklistPanel` shows all its row labels from its first frame. To light, dim or reveal something on a beat, give it its own element with its own `life`: a `glowPool` recipe that fades in, a `$bgRaised` rect that fades over a row to dim it, one `checkRow` port per row.
- **No scale or rotation above a port.** A port inside a scaled or rotated group is drawn baked. A `life` look (pop, unfold, rise) is fine. A layout that "compacts" or moves a group of ports is not possible: plan fixed positions.
- Every element that moves needs `life` (`BK.life()` options + `name`). `name` is the Inspector label: make it short and clear. Kinds: `enter` fade, rise, drop, pop, snap, blur, slide-left, slide-right, mask-up, mask-down, wipe-right, wipe-left, scale-x, scale-y, iris, unfold, none · `idle` card, float, breathe, drift, sway, hover, still · `exit` fade, sink, lift, shrink, blur, wipe-right, wipe-left, mask-down (`motion-kit` skill, API table).
- Beats are cue references: `"@cue"`, `"@cue+0.2"`, `"@cue-3f"`, `"@a..@b"`. Only `at` / `until` and port ramps become controls. `enterDur` / `exitDur` / `idleStrength` are numbers baked into the expressions, with no warning. The builder warns only when a cue reference drives no control.
- `transform` on an element is an SVG transform string (`"translate(0 110)"`). Use translation only.
- Palette tokens: `"$accent"`, `"$accent2"`, `"$bgRaised"`, `"$border"`, `"$text"`, `"$muted"`, `"$sans"`, `"$mono"`.

### 2. Make The Per-Shot Sheet From The Cut

```bash
python3 tools/edit/word_beats.py out/edit/<p>/edit_words.json <design beats.json> --rec=<R> --frames=<N> \
    --map="<cue>=<word>,<cue>=<word>#2,<cue>=<word>+0.1" --out=out/edit/<p>/fusion/<shot>/beats.r1.json
node tools/beats.mjs out/edit/<p>/fusion/<shot>/beats.r1.json
```

- `R` = the record frame of comp frame 0, relative to the timeline start (marker frame − A × fps, or the old MP4's record frame).
- Map the cues that sit on a spoken word. Unmapped cues keep their design gap to the nearest earlier mapped cue.
- `out/edit/<p>/shot_windows.md` lists the words after each marker as `+d:word`, with `d` in seconds from the **marker**. Shot time = A + d. A word anchor matches the first such word at or after shot time 0 (= `R`), not after the marker.
- `word#2` = the 2nd match. Matching ignores case and punctuation but not contractions: "it's" is not "it". Count the matches yourself when a word repeats.

### 3. Build

```bash
FENGARI="$TMPDIR/m2" node tools/fusion/build-comp.mjs tools/fusion/shots/<shot>.json \
    --beats out/edit/<p>/fusion/<shot>/beats.r1.json --out out/fusion/<p> --preview fusion-<p>
```

Done when the output says `lint: clean` and `offline: ok` (exit code 0). Read every `warn:` line: a warning means a look or a timing is baked or lost. The report `out/fusion/<p>/<Name>.report.json` holds the controls, the beat table and the sample frames.

`--preview` regenerates `hyperframes/clips/fusion-<p>/` with every shot in `--out`. Use one `--out` folder per project.

### 4. Look At The Preview

```bash
node -e 'const t=require("./hyperframes/clips/fusion-<p>/times.json").shots["<Name>"].at; console.log(t.join(","))'
npm --prefix hyperframes run snapshot -- clips/fusion-<p> --at <times> --no-end --describe false
```

Delete `hyperframes/clips/fusion-<p>/snapshots/` before a second pass (old frames stay there). Open the PNGs in `hyperframes/clips/fusion-<p>/snapshots/`. Check the first frame (not empty), every entrance, every port at its beat, text at the edges, and the last frame. The preview is the JS reference of the comp (`BK.fusion.shotAt()`), so a fault here is a fault in Resolve. The preview does not draw character layers.

### 5. Character Layer (Optional)

A mascot/character is a baked ProRes 4444 movie inside the comp, not a drawing. Contract: FUSION.md "Character Layers".

1. Make a layer clip `hyperframes/clips/character-layer-<shot>/` (copy an existing layer clip if you have one). Keep the body transparent and the character alone. Act the character with its own doc/skill if the workspace defines one.
2. Its `beats.json`: `fps` 23.976023976023978, layer time (frame 0 = the layer's first frame), every cue on a whole frame, `"layer": { "frames": <content frames>, "baseline": [x, y], "u": <character unit px> }`. Cues with `sfx` become shot sounds.
3. Render it padded to the shot:
   ```bash
   node tools/fusion/render-layer.mjs hyperframes/clips/character-layer-<shot> --out out/fusion/layers/<Shot>.layer.mov --frames <N>
   ```
4. Add the element to the spec and build again (step 3):
   `{ "layer": "../../../hyperframes/clips/character-layer-<shot>", "name": "Layer", "file": "../../../out/fusion/layers/<Shot>.layer.mov", "at": "@<cue>-24f", "source": "item" }`

One item layer per shot. The movie IS the timeline item, so it relinks with the Media Pool. Published: "Layer At" (frames), "Layer Position", "Layer Scale".

### 6. SFX + Placement Plan

```bash
node tools/fusion/place-shot.mjs out/fusion/<p>/<Name>.report.json --rec <R> --dir out/edit/<p>/fusion/<shot>
```

It mixes the sheet (`mix.mjs`), runs `sync-check`, writes the −15 dB edit copy and `placement.json`. Done when it prints `0 fail`. ("N swells (manual)" counts ambience beds, which `sync-check` does not check: listen to those once.) `placement.json`: `video` (the V2 row; `carrier: true`, or `media` = the layer movie), `sfx` (the A2 row), `comp`, `cueRec` (the record frame of every cue).

**Dry-run stop point.** Steps 1–6 change nothing in Resolve.

### 7. Place In Resolve

All `execute` blocks start with `const R = tools["davinci-resolve"];`. `execute` cannot read files: paste the values from `placement.json`. Item indexes are 0-based; track indexes are 1-based.

**7a. Check the project and make the duplicate timeline.**

```js
const R = tools["davinci-resolve"];
const pj = (await R.project_manager({action:"get_current"})).result;          // must be the edit's project
await R.project_manager({action:"save"});
await R.timeline({action:"set_current", params:{name:"<Edit Timeline>"}});
await R.timeline({action:"duplicate", params:{name:"<Edit Timeline> - Fusion <shot>"}});
const cur = (await R.timeline({action:"get_current"})).result;               // the duplicate is current now: check the name
return {pj, cur};
```

**7b. A carrier (only for a shot WITHOUT an item layer).** One long Fusion Clip serves every shot up to 1800 frames. A project keeps one (in the original edit it was "Fusion Clip 2", id `148c0518-4afe-42de-abe5-a846a9bcf92f` — an id is per project). For a new project make one on a scratch timeline (never on the edit), then return to the duplicate:

```js
const R = tools["davinci-resolve"];
await R.media_pool({action:"create_timeline", params:{name:"_fusion_carriers_long", if_exists:"reuse"}});
for (let i = 0; i < 15; i++) {
  await R.timeline_markers({action:"set_current_timecode", params:{timecode:"01:00:00:00"}});
  await R.timeline({action:"insert_fusion_composition"});
}
const v1 = (await R.timeline({action:"get_items", params:{track_type:"video", index:1}})).result.items;
await R.timeline({action:"create_fusion_clip", params:{clip_ids: v1.map(i => i.id)}});
const clips = (await R.folder({action:"get_clips", params:{path:"Master"}})).result.clips;  // the new "Fusion Clip N" (1800 frames) is the carrier
await R.timeline({action:"set_current", params:{name:"<Edit Timeline> - Fusion <shot>"}});
return clips.filter(c => /Fusion Clip/.test(c.name));
```

**7c. Place the item + the SFX, then import the comp.**

```js
const R = tools["davinci-resolve"];
const pl = {/* paste placement.json: video, sfx, comp */};
const CARRIER_ID = "<carrier id>";                     // not used when pl.video.media is set
const BIN = "Master/Fusion <p>";                       // make it first: media_pool add_subfolder {parent_path:"Master", name:"Fusion <p>"}
const sfx = (await R.media_pool({action:"safe_import_media", params:{paths:[pl.sfx.file], target_folder:BIN}})).result.clips[0];
let vid = CARRIER_ID;
if (pl.video.media) vid = (await R.media_pool({action:"safe_import_media", params:{paths:[pl.video.media], target_folder:"Master/Fusion Layers"}})).result.clips[0].id;
const {media, note, carrier, ...vrow} = pl.video;
const {file, secs, ...arow} = pl.sfx;
await R.timeline_versioning({action:"begin_run", params:{label:"place <shot>"}});
const app = (await R.media_pool({action:"append_to_timeline", params:{clip_infos:[{...vrow, clip_id:vid}, {...arow, clip_id:sfx.id}]}})).result;
await R.timeline_versioning({action:"end_run"});
const v2 = (await R.timeline({action:"get_items", params:{track_type:"video", index:pl.video.track_index}})).result.items;
const k = v2.findIndex(i => i.id === app.items[0].timeline_item_id);
const imp = await R.timeline_item_fusion({action:"import_comp", params:{track_type:"video", track_index:pl.video.track_index, item_index:k, path:pl.comp}});
return {k, imp, item: v2[k]};
```

- The track must exist (`timeline add_track {track_type:"video"}`). `end_frame` is exclusive. `record_frame` is relative: never add `record_frame_mode:"absolute"`.
- If V2 already has an MP4 of the same shot, delete it and its A2 SFX first, in the same versioning run: `timeline delete_clips {clip_ids:[...], ripple:false}`. Never `ripple:true`.
- An item with no imported comp fails to render. Always import.

**7d. Prove it with captures.** One capture per key beat (for example the first port beat and the last frame). `frame` is absolute:

```js
const R = tools["davinci-resolve"];
const cur = (await R.timeline({action:"get_current"})).result;
return await R.timeline_frame({action:"capture", params:{frame: cur.start_frame + <R> + <comp frame>, quality:"preview", max_width:960}});
```

The capture comes back as an image. Compare it with the preview snapshot at the same comp frame. For pixel measurements render PNGs instead (step 9 pattern, `format:"png"`, `codec:"RGB8"`).

### 8. After The Editor Changes A Beat

The editor edits on the **Fusion page** (select the V2 clip → Fusion page → click the shot's group node → Inspector). The Edit-page Inspector does not show the controls.

**8a. Export the comp and read the item start.**

```js
const R = tools["davinci-resolve"];
const DIR = "<abs path>/out/edit/<p>/fusion/<shot>/readback/";      // the folder must exist (mkdir -p first)
const cur = (await R.timeline({action:"get_current"})).result;
const v2 = (await R.timeline({action:"get_items", params:{track_type:"video", index:2}})).result.items;
const k = v2.findIndex(i => i.name === "<item name>" && i.start - cur.start_frame === <R>);
let ex = await R.timeline_item_fusion({action:"export_comp", params:{track_type:"video", track_index:2, item_index:k, index:1, path:DIR + "edit-1.comp"}});
if (!ex.result?.success) ex = await R.timeline_item_fusion({action:"export_comp", params:{track_type:"video", track_index:2, item_index:k, index:1, path:DIR + "edit-1.comp"}});
return {ex, itemStart: v2[k].start - cur.start_frame};
```

Wait for the file before you read it (it can appear a moment late).

**8b. Sync.**

```bash
node tools/fusion/sync-from-fusion.mjs out/edit/<p>/fusion/<shot>/placement.json \
    --comp out/edit/<p>/fusion/<shot>/readback/edit-1.comp --item-start <itemStart>
# the next time: pass the newest sync-rN.json instead of placement.json
```

It writes `beats.r<N>.json`, the new SFX and `sync-r<N>.json`. Read `moves`, `partial`, `conflicts` and `align`. A `partial` note means only some controls of one beat moved: the sound follows the move; `align` lists the other controls (optional, set them with `fusion_comp set_input` on the group). "Layer At" moves all of a layer's cues together. No moves = nothing to do.

**8c. Swap the SFX on A2.**

```js
const R = tools["davinci-resolve"];
const s = {/* paste sync-rN.json a2 */};
const BIN = "Master/Fusion <p>";
const neu = (await R.media_pool({action:"safe_import_media", params:{paths:[s.append.file], target_folder:BIN}})).result.clips[0];
const cur = (await R.timeline({action:"get_current"})).result;
const a2 = (await R.timeline({action:"get_items", params:{track_type:"audio", index:2}})).result.items;
const old = a2.find(i => i.name === s.delete.name && i.start - cur.start_frame === s.delete.record_frame);
await R.timeline_versioning({action:"begin_run", params:{label:"sync <shot> r<N>"}});
await R.timeline({action:"delete_clips", params:{clip_ids:[old.id], ripple:false}});
const {file, secs, ...row} = s.append;
await R.media_pool({action:"append_to_timeline", params:{clip_infos:[{...row, clip_id:neu.id}]}});
await R.timeline_versioning({action:"end_run"});
return (await R.timeline({action:"get_items", params:{track_type:"audio", index:2}})).result.items.length;  // same count as before
```

`a2` has `delete` (`name`, `record_frame`, `track_index`) and `append` (`file`, `secs`, then the `append_to_timeline` row). Read back V2 and A2: only the one A2 item may differ.

### 9. Timeline-Render Proof

The SFX sync is proven only on a render with the voice OFF (FUSION.md trap 14).

```js
const R = tools["davinci-resolve"];
const OUT = "<session temp>/render-<shot>-r<N>";                 // create the folder first
const cur = (await R.timeline({action:"get_current"})).result;
const a1 = (await R.timeline({action:"get_items", params:{track_type:"audio", index:1}})).result.items;
const lo = cur.start_frame + <R>, hi = lo + <N> - 1;
const voice = a1.map((it, i) => ({i, it})).filter(({it}) => it.end > lo && it.start <= hi);
for (const {i} of voice) await R.timeline_item({action:"set_clip_enabled", params:{track_type:"audio", track_index:1, item_index:i, enabled:false}});
const job = (await R.render({action:"prepare_render_job", params:{target_dir:OUT, format:"mov", codec:"H264", custom_name:"<shot>-r<N>",
  settings:{MarkIn:lo, MarkOut:hi, AudioCodec:"lpcm"}}})).result;
if (!job.job_id) return {error:"job_id null: folder missing or a render is running", job};
const jobs = (await R.render({action:"list_jobs"})).result.jobs;          // check TimelineName of this job
await R.render({action:"start", params:{job_ids:[job.job_id]}});
let st; for (let n = 0; n < 2000; n++) { st = (await R.render({action:"is_rendering"})).result; if (!st.rendering) break; }
for (const {i} of voice) await R.timeline_item({action:"set_clip_enabled", params:{track_type:"audio", track_index:1, item_index:i, enabled:true}});
const back = [];
for (const {i} of voice) back.push((await R.timeline_item({action:"get_clip_enabled", params:{track_type:"audio", track_index:1, item_index:i}})).result);
return {job, jobs, status: (await R.render({action:"get_job_status", params:{job_id:job.job_id}})).result, back};
```

```bash
node tools/sync-check.mjs out/edit/<p>/fusion/<shot>/beats.r<N>.json <OUT>/<shot>-r<N>.mov --strip
```

Done when `sync-check` says `0 fail` and every voice item reads `enabled: true` again. Never use `set_track_enable`. Never call `render start` without `job_ids`. If `execute` stops before the enable loop, run the enable loop again at once.

### 10. Handoff Package

```js
const R = tools["davinci-resolve"];
const PKG = "<abs path>/out/handoff/<Package>/";
await R.project_manager({action:"export_project", params:{name:"<Project>", path:PKG + "Project/<Project>.drp", with_stills_and_luts:false}});
await R.timeline({action:"export_timeline_checked", params:{path:PKG + "Timeline/<TL>.fcpxml", format:"FCPXML", require_temp_path:false}});
```

```bash
python3 tools/edit/handoff.py <Package> out/edit/<p>/fusion/<shot>/sync-r<N>.json     # or placement.json; several: comma-separated
# write the package README.md (what is new · not included · relink steps · checks), then run handoff.py again to zip
```

The comp travels inside the `.drp`. The layer movie goes to `Media/Fusion Layers/`, the SFX to `Media/B-Roll SFX/`. The README tells the editor: relink each `Media/` subfolder ("Relink Selected Clips" searches subfolders; the API relink does not), edit on the Fusion page, turn on the Fusion render cache for smooth playback (see "Cost Notes"), and ask for a sync run after a beat change.

## Rules

- Plan → spec → sheet → build → look → place → capture → (sync → render proof) → handoff. Look at the frames at every visual step.
- `lint: clean` and `offline: ok` on every comp. A new failure in Resolve gets a `lintComp` rule (`kit/src/fusion/macro.ts`).
- Sound timing comes from the beat sheet only. Never move an SFX item by hand; run `sync-from-fusion`.
- One versioning run per batch of timeline mutations. Each destructive call outside a run makes one archive timeline.
- Fonts in a comp: Inter or JetBrains Mono only, in the proven styles. An unknown font fails the whole render (FUSION.md contract 7).
- After a kit change: `node kit/build.mjs`, then build again.
- Commit only (no remote). `out/` is not in git; commit the spec, the layer clip and the docs.

## Traps (Short List)

Full list: FUSION.md "Resolve MCP Traps Found In M0" and "The `.comp` File Contract".

- `insert_fusion_composition` ripple-inserts at the playhead: use it only on the scratch carrier timeline.
- A carrier shorter than the shot holds its last frame. `place-shot` refuses a shot longer than `--carrier-frames` (1800).
- The comp frame on the item's first frame is the comp's `RenderRange` start, not the left offset. `sync-from-fusion` reads it from the exported comp.
- `export_comp` can say `false` on its first call and fails silently if the folder is missing.
- `prepare_render_job` returns `job_id: null` when the folder is missing or a render runs. A path with a space can be refused: use the session temp folder.
- `timeline duplicate` makes the copy current. Check `get_current` before the next mutation.

## Cost Notes

- Build: about 2 s per shot (the layer shot, 290 tools, with the offline check). The mix in `place-shot` adds a few seconds.
- Render cost per 4K frame in Resolve (FUSION.md "Shot Builder" cost table): 38–109 ms for 120-frame shots; a full shot on the timeline with the camera: about 180 ms (MP4 encode included), the layer shot about 240 ms. Real time at 23.976 needs under 42 ms per frame, so a Fusion shot does not play in real time without a cache.
- Playback in the viewer (the user, the layer shot on `Example Timeline - Fusion M6`, Edit page, half proxy): render cache off **17.6 fps** (stutters); Render Cache User + "Render Cache Fusion Output" On: the cache fills in **1–2 min**, then **24 fps** (real time). Tell the editor in the handoff README: Playback → Render Cache → User, then right-click the Fusion clip → Render Cache Fusion Output → On, and wait for the red bar above the clip to turn blue.
- `--domain 48` cuts render time where lives dominate (S01: −40 %), not where ports dominate. It is opt-in: a label that grows past the box + 48 px is cut.
- A character layer adds about 0.5 MB per frame of movie (the montage shot: 186 MB for 390 frames).
