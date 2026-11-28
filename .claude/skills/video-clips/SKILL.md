---
name: video-clips
description: This skill should be used when cutting a long video into clips — course lesson clips, X-thread video cuts, "chop the file so we have video for each section", "cut the clips for the x thread", "quick snip of the part where I say…", or splitting a workshop/tutorial recording by its SRT. Covers timecode derivation from the real SRT, sentence-snapped cut points, the proven ffmpeg intro-card + re-encode + concat recipe, and burned-in subtitle styling.
version: 1.0.0
---

# Video Clips — cut a long video into lesson/thread clips

The recurring job: the user hands over a video file (usually in `~/Downloads/` or an external volume) plus its `.srt`, and wants it split into clips — for course lessons, for X-thread video posts, or a one-off snip ("the part where I say…").

## Non-negotiable rules (each one cost a redo once)

1. **Timecodes come from the real SRT, never from transcript-text estimates.** A prose transcript gave a ~28-min estimate for a 58-min video. Parse the SRT cues; if a newer SRT version arrives (`… ver3.srt`), re-derive everything from it.
2. **Snap cut points to the end of a sentence** — read the cue *text* around the boundary, not just the clock. Find natural boundaries by searching the SRT for transition phrases ("Next up…", "So what is…", "Let's move on…", "thanks for watching").
3. **Confirm the split map with the user before cutting.** Present a table: clip # / title / start / end / duration. Anything over ~12 min is a candidate to split further.
4. **Clips must not loop conceptually** — each ends at its natural last frame; don't pad or fade to the next section's opening line.
5. **macOS sandbox gotcha:** Bash often can't read `~/Downloads/` or external volumes directly — `cp` the video and SRT to the scratchpad first; if that fails, ask the user to re-share the path to grant access.
6. Probe the source before planning: `ffprobe -v error -show_entries format=duration:stream=codec_type,codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 "<video>"`.

## The cut recipe

Use `scripts/cut_clips.sh` in this skill — it is the proven recipe (2-second title-card intro with fade + silent audio, **re-encoded** body so concat is clean, then stream-copy concat). Copy it to the scratchpad, fill in the variables and the `cut_one` lines, run it. Key facts baked into it:

- Body segments are **re-encoded** (30 fps / yuv420p / 48 kHz stereo) — stream-copying cuts lands on non-keyframes and breaks concat.
- Intro cards are optional: for X-thread cuts and one-off snips, skip the card (`cut_one` has a `--no-card` mode).
- Output naming: `<lesson-number>-<slug>.mp4` for course lessons (e.g. `2.5.3-intro-to-agents.mp4`), `<post-number>-<slug>.mp4` for thread cuts.

## Title cards (course lesson clips only)

Use your own card template — a simple branded HTML page rendered to PNG via headless Chrome works well. Render at 1280×720 PNG per card, then feed to the cut script.

## Burned-in subtitles (when asked)

Match your brand's caption style (font/weight/color decisions are yours). For **animated callout chips or a build-on roadmap "plan" panel** (not plain captions), use the **`video-callouts` skill** instead — it renders configurable chip styles with motion as a Remotion overlay. Burn plain captions with:

```bash
ffmpeg -i clip.mp4 -vf "subtitles=clip.srt:force_style='FontName=Inter,FontSize=18,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,Outline=1,MarginV=40'" -c:a copy out.mp4
```

Slice the master SRT per clip first (shift timestamps by the clip's start offset) — don't burn the full-video SRT into a segment.

## Destinations

- Course lesson clips → your course-content folder (e.g. `content/course/<module-slug>/clips/`)
- X-thread cuts → next to the thread draft (e.g. `content/<slug>/x/clips/`, referenced from the thread, one clip per post where it fits)
- One-off snips → wherever the user says; default next to the source video.

Report a table of produced files with durations, and flag any clip whose duration drifted >2s from the plan.
