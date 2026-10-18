#!/usr/bin/env node
// frame-review.mjs — layout review of rendered video frames with a cheap
// vision model via Venice. Built for Remotion b-roll QA: catch clipping,
// overlap, misalignment, edge-bleed, text overflow, and contrast problems
// before a clip ships.
//
// Usage:
//   node frame-review.mjs <image.jpg|png> [more images...]
//   node frame-review.mjs --video clip.mp4 --frame 2 [--frame 140]
//   options:
//     --model <id>     Venice model (default: mistral-small-3-2-24b-instruct;
//                      fallback: qwen3-5-9b). Or set VISION_MODEL.
//     --prompt <text>  Override the review prompt.
//     --width <px>     Extracted-frame width (default 1280).
//     --ocr            Transcribe-all-text mode instead of layout review.
//
// API key: VENICE_API_KEY from the environment, else a gitignored .env at the
// workspace root. The key is never printed.

import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { resolve, dirname, extname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

// ---- args --------------------------------------------------------------------
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const has = (name) => args.includes(`--${name}`);
const MODEL = process.env.VISION_MODEL || opt("model", "mistral-small-3-2-24b-instruct");
const WIDTH = Number(opt("width", 1280));
const OCR = has("ocr");
const videos = args
  .map((a, i) => (a === "--video" ? args[i + 1] : null))
  .filter((v) => v !== null);
const frames = args
  .map((a, i) => (a === "--frame" ? Number(args[i + 1]) : null))
  .filter((v) => v !== null);
const images = args.filter(
  (a, i) =>
    !a.startsWith("--") &&
    (i === 0 || !["--model", "--prompt", "--width", "--video", "--frame"].includes(args[i - 1]))
);

// ---- API key ------------------------------------------------------------------
function loadKey() {
  if (process.env.VENICE_API_KEY) return;
  // this workspace's own key (.env at the workspace root) — stays inside the workspace
  const here = dirname(new URL(import.meta.url).pathname);
  const ws = join(here, "..", "..", "..", "..", ".env");
  if (existsSync(ws)) {
    for (const line of readFileSync(ws, "utf8").split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?VENICE_API_KEY\s*=\s*(.+?)\s*$/);
      if (m && m[1].length > 20) process.env.VENICE_API_KEY = m[1].replace(/^["']|["']$/g, "");
    }
  }
  if (!process.env.VENICE_API_KEY) {
    console.error("VENICE_API_KEY not found (env or .env at the workspace root)");
    process.exit(1);
  }
}

// ---- frame extraction ----------------------------------------------------------
function extractFrame(mp4, n, width) {
  const dir = mkdtempSync(join(tmpdir(), "frame-review-"));
  const out = join(dir, `f${n}.jpg`);
  execFileSync("ffmpeg", [
    "-y", "-v", "error", "-i", mp4,
    "-vf", `select=eq(n\\,${n}),scale=${width}:-1`,
    "-frames:v", "1", out,
  ]);
  return out;
}

// ---- review prompt ---------------------------------------------------------------
const LAYOUT_PROMPT = `You are QA-reviewing a single rendered video frame from a motion-graphics piece. Report LAYOUT defects only:
- elements clipped or cut off by the frame edge
- elements overlapping that should not
- misalignment / off-center / uneven spacing
- text overflowing its container or wrapping badly
- elements sitting too close to the frame edge (unsafe margins)
- contrast so low an element is illegible
For each issue: one line — severity (HIGH/MED/LOW), what it is, approximate position (x%, y% of width/height). Be concrete and skeptical, but do not invent issues. Do not comment on the copy, the content, the colors' brand fit, or animation timing. If the frame is clean, answer exactly: CLEAN.`;

const OCR_PROMPT =
  "Transcribe EVERY text you can see in this image, verbatim, in reading order. Flag anything garbled, misspelled, truncated, or unexpected.";

const prompt = opt("prompt", null) || (OCR ? OCR_PROMPT : LAYOUT_PROMPT);

// ---- main ------------------------------------------------------------------------
loadKey();

const targets = [];
for (const video of videos) {
  const list = frames.length ? frames : [0];
  for (const n of list) targets.push(extractFrame(resolve(video), n, WIDTH));
}
targets.push(...images.map((p) => resolve(p)));
if (!targets.length) {
  console.error("nothing to review — pass image paths or --video <mp4> --frame <n>");
  process.exit(1);
}

for (const img of targets) {
  const buf = readFileSync(img);
  const mime = extname(img) === ".png" ? "image/png" : "image/jpeg";
  const dataUrl = `data:${mime};base64,${buf.toString("base64")}`;
  const res = await fetch("https://api.venice.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.VENICE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
      temperature: 0.1,
      max_tokens: 900,
    }),
  });
  if (!res.ok) {
    console.error(`${img}: API ${res.status} ${await res.text()}`);
    process.exitCode = 1;
    continue;
  }
  const j = await res.json();
  console.log(`=== ${img} (model: ${MODEL}) ===`);
  console.log(j.choices?.[0]?.message?.content?.trim() || "(empty response)");
  console.log();
}
