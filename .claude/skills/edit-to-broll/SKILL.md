---
name: edit-to-broll
description: Fill the b-roll markers on an edited DaVinci Resolve timeline end to end — word timings from the cut, a build spec with clip-time cues, parallel builders, contact-sheet QA, frame-exact placement on V2/A2 with -15 dB SFX, marker flip, and an editor handoff UPDATE zip. Use when the user says "build the markers", "there are N markers left to generate/animate", "fill the b-roll in the Resolve project", "place the new clips", or "zip the handoff with only the new files".
---

# Edit To B-Roll

The loop that turned 18 red markers in a real edit into placed, synced clips and a 553 MB update zip in one session (2026-10-16). Use it for any talking-head edit with b-roll markers. Make each clip with `broll-director`; this skill is the layer around it.

## 0. Find The Work

```js
// execute: open the project, read the markers (frames are relative to the timeline start)
const R = tools["davinci-resolve"];
await R.project_manager({action:"load", params:{name:"<Project>"}});
const cur = (await R.timeline({action:"get_current"})).result;            // start_frame, end_frame
const m = (await R.timeline_markers({action:"get_all"})).markers;         // {"<frame>": {color,name,note}}
```

- Red = not built. Blue = placeholder to replace. Yellow = edit calls (leave them alone). Green = built.
- Read the project's shot list and any earlier edit notes (`out/edit/<project>/`). The marker sits on the **hit word**.

## 1. Timings From The Cut, Not The Raw Take

```bash
python3 tools/edit/transcribe_words.py <edit-mixdown.wav|mp4> out/edit/<p>/edit_words.json
python3 tools/edit/shot_windows.py out/edit/<p>/edit_words.json markers.json --out=out/edit/<p>/shot_windows.md
```

`shot_windows.md` lists every word after each marker as `+d.d:word` (seconds from the marker). This is the only timing source that survives the edit: pauses were shortened and takes were reordered, so raw-SRT spans are wrong by seconds.

## 2. Write The Build Spec

One markdown file per edit, for example `<video>.build-specs.md`.

- Per shot: folder name, renderer, **A** (the clip time that lands on the marker), **duration**, then every visual event as a **clip time** = `A + d`.
- **A** is about 1.0 s, so the first element is up before the word. Make it larger when the shot must cover lines *before* the marker (a past shot used 10.5 s to cover its left-lane lines).
- **Duration** is at most the gap to the next b-roll item on the track (subtract the next clip's own A). Aim for 7 s of live hold after the last event when the gap allows it.
- When an existing item (a desk shot) sits inside the window, plan a **split**: no events during the hidden span.
- Group setup/payoff pairs into one builder (graveyard → collapse, page → shelf → closing). Give a shared drawing one new file (for example `hyperframes/lib/<x>.js`), owned by that builder only.

## 3. Build In Parallel

- At most 6 builders at once (14-core Mac, 36 GB). Each gets `docs/BUILDER-BRIEF.md` + its shot list + the spec. That replaces 10 docs per builder.
- Before you start, check `df -h /System/Volumes/Data`: plan about 5 GB per running 4K render. `broll.mjs` refuses below 8 GB free.
- Builders report deviations. Read each report: two of six found `--scale=2` gave 8K (fixed in `broll.mjs` now).

## 4. QA Each Clip When It Lands

```bash
bash tools/contact-sheet.sh <name> 0.3 <key events…> <last-0.2>     # one image per clip → out/qa/
tail -1 out/broll/<name>/sync/report.txt                           # 0 fail
```

Look for: an empty first frame, text at the edges, overlaps, and secondary elements too dark. Accept or send back before you place the clip.

## 5. Place In Resolve

```bash
# dump the target track(s) first (execute snippet below), then:
python3 tools/edit/place.py <shots.json> <markers.json> <track_dump.json> --out=out/edit/<p>/placement.json
```

The planner trims heads that start inside an existing item, trims tails to the next item, splits around a named item, and gives audio source frames at the **timeline** rate (a WAV takes the project rate at import).

```js
// execute: dump V2 for place.py (leave out items you will delete, e.g. a placeholder)
const v2 = (await R.timeline({action:"get_items", params:{track_type:"video", index:2}})).result.items;
return JSON.stringify({track:2, items: v2.filter(i=>!/placeholder-name/.test(i.name))
  .map(i=>({name:i.name, start:i.start-cur.start_frame, end:i.end-cur.start_frame})), tl_end_rel: cur.end_frame-cur.start_frame});
```

```js
// execute: import, place, flip markers (paste the placement rows; execute cannot read files)
const rows = [/* from placement.json: name, file, sfx, track, rec, sf, ef, a_sf, a_ef */];
const v = (await R.media_pool({action:"safe_import_media", params:{paths:[...new Set(rows.map(r=>r.file))], target_folder:"B-Roll <P>"}})).result.clips;
const a = (await R.media_pool({action:"safe_import_media", params:{paths:[...new Set(rows.map(r=>r.sfx))], target_folder:"B-Roll SFX -15dB"}})).result.clips;
await R.timeline_versioning({action:"begin_run", params:{label:"place …"}});   // ONE archive for the batch
const infos = rows.flatMap(r => [
  {clip_id: v.find(c=>r.file.endsWith(c.name)).id, start_frame:r.sf, end_frame:r.ef, record_frame:r.rec, track_index:r.track, media_type:1},
  {clip_id: a.find(c=>r.sfx.endsWith(c.name)).id, start_frame:r.a_sf, end_frame:r.a_ef, record_frame:r.rec, track_index:r.track, media_type:2}]);
await R.media_pool({action:"append_to_timeline", params:{clip_infos: infos}});
for (const [f, name, note] of flips) {                                          // markers have no recolour: delete + add
  await R.timeline_markers({action:"delete_at_frame", params:{frame:f}});
  await R.timeline_markers({action:"add", params:{frame:f, color:"Green", name, note, duration:1}});
}
await R.timeline_versioning({action:"end_run"});
// read back V2 + A2 and compare start/end with the plan
```

- **Replace a placeholder:** `timeline delete_clips {clip_ids:[videoId, audioId], ripple:false}` inside the same run, then place.
- **An overlay with alpha** (lower third `.alpha.mov`): `timeline add_track {track_type:"video"}` and `{track_type:"audio", options:{audio_type:"stereo"}}`, then place on the new index. Its stand-ins stay; tell the editor.
- **One-frame A2 collision:** a WAV can end one frame after its video. If the next clip starts on that frame, start its audio one frame later (`a_sf+1`, `rec+1`).
- **Proof:** `timeline_frame capture {frame: start_frame + f, quality:"preview", max_width:960}` at one hit word. It is the processed timeline output, so you see the composite.

## 5b. Fusion Shots (Editable, No MP4)

A graphic shot can go on V2 as a live Fusion comp instead of an MP4. Use the **`fusion-broll`** skill for the whole loop: shot spec, per-shot sheet from `edit_words.json` (`tools/edit/word_beats.py`), build, preview, an optional character layer, SFX + placement plan, the Resolve steps on a duplicate of the edit timeline, sync after an editor's beat change, the timeline-render proof and the handoff. Contract: `docs/FUSION.md`.

What changes in this skill for a Fusion shot: step 3 (build) is `build-comp.mjs` instead of a renderer; step 4 (QA) is the preview snapshot and a timeline capture; step 5 placement comes from `place-shot.mjs`, not `place.py`; step 6 takes the shot's `placement.json` / newest `sync-rN.json`.

## 6. Handoff Update Zip (Only New Files)

```js
// execute: exports (export_project, not safe_project_export — that one demands an _mcp_ name)
await R.project_manager({action:"export_project", params:{name:"<Project>", path:PKG+"Project/<Project>.drp", with_stills_and_luts:false}});
await R.timeline({action:"export_timeline_checked", params:{path:PKG+"Timeline/<TL>.fcpxml", format:"FCPXML", require_temp_path:false}});
await R.timeline({action:"export_timeline_checked", params:{path:PKG+"Timeline/<TL>.edl", format:"EDL", require_temp_path:false}});
// markers CSV: Timecode,Color,Name,Note — TC from (frame + start_frame) at 24 fps NDF counting
```

```bash
python3 tools/edit/handoff.py <Package-Name> out/edit/<p>/placement.json --docs="<video>.build-specs.md"
# write README.md (what is new · not included · relink steps · new clips table · edit calls · checks · markers), then run again to zip
```

Fusion shots: pass the shot's `placement.json` / newest `sync-rN.json` instead (comma-separated for several). The layer movie goes to `Media/Fusion Layers/`; the comp travels in the `.drp`. Tell the editor to relink each `Media/` subfolder.

Media are symlinks; `zip` follows them, so the folder costs no disk. The script tests the zip (`unzip -tq`).

## Cost Notes (Why This Exists)

- The original batch spent most tokens on: each builder re-reading about 10 docs (now `docs/BUILDER-BRIEF.md`), rediscovering drawing code in old clips (now `docs/RECIPES.md`), and hand-mapping times (now `tools/edit/`).
- Check the disk before a parallel 4K batch. It went from 30 GB to 1 GB free mid-batch.
- Render at the timeline frame rate (`--fps=24000/1001` for HyperFrames; `"fps": 23.976023976` in the beat sheet for Remotion — verified to render as 24000/1001). 30 fps clips on a 23.976 timeline drop frames in a cadence.
