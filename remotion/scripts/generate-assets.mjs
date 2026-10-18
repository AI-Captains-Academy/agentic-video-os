#!/usr/bin/env node
/**
 * Asset generator for this Remotion project (Venice API).
 *
 * Generates the two kinds of media a composition uses — a still IMAGE and an
 * IMAGE-TO-VIDEO clip — with the Venice API, and writes them into public/ so a
 * composition can pick them up via staticFile().
 *
 * The bundled example already ships with assets, so you DO NOT need this to
 * preview or render. Use it to regenerate the example's media, or to make your own.
 *
 * Setup:
 *   cp .env.example .env   # then put your key in VENICE_API_KEY
 *
 * Usage:
 *   # an image (defaults regenerate the example's hero still)
 *   node scripts/generate-assets.mjs image \
 *     --prompt "Your subject, your style keywords, your palette anchors" \
 *     --out public/agentic/IMG1-hero.png
 *
 *   # an image-to-video clip from an existing still
 *   node scripts/generate-assets.mjs video \
 *     --image public/agentic/IMG1-hero.png \
 *     --prompt "the scene comes gently alive, slow cinematic camera push, photoreal" \
 *     --out public/agentic/clips/s5-action.mp4
 *
 * Options (both): --model <id>  --aspect <16:9|1:1|9:16>  --resolution <1080p|4K>
 * Video only:     --duration <5s|8s>
 *
 * Heads-up: image-to-video (and 4K) is a paid generation and can be slow. Price it
 * via the Venice dashboard before committing.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const API_BASE = "https://api.venice.ai/api/v1";

const DEFAULT_IMAGE_MODEL = "nano-banana-pro";
const DEFAULT_VIDEO_MODEL = "seedance-2-0-image-to-video";

const NEGATIVE =
  "low quality, low resolution, blurry, soft focus, motion blur, distortion, " +
  "warped anatomy, extra limbs, deformed, plastic, CGI sheen, oversaturation, " +
  "watermark, text, logo, cartoon, illustration";

// ---- args ------------------------------------------------------------------
function parseArgs(argv) {
  const cmd = argv[0];
  const opts = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      opts[key] = val;
    }
  }
  return { cmd, opts };
}

function loadKey() {
  if (process.env.VENICE_API_KEY) return process.env.VENICE_API_KEY;
  const envFile = path.join(ROOT, ".env");
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
      const m = line.match(/^\s*VENICE_API_KEY\s*=\s*(.+)\s*$/);
      if (m) return m[1].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  throw new Error("VENICE_API_KEY not set. Copy .env.example to .env and add your key.");
}

const authHeaders = (key) => ({
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resolveOut = (p) => path.isAbsolute(p) ? p : path.join(ROOT, p);

function ensureDir(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

// ---- image -----------------------------------------------------------------
async function generateImage(key, opts) {
  const prompt = opts.prompt || "A minimal geometric abstract composition on a near-black background, soft accent glow, hairline grid, clean and modern";
  const out = resolveOut(opts.out || "public/agentic/IMG1-hero.png");
  const model = opts.model || DEFAULT_IMAGE_MODEL;
  const aspect = opts.aspect || "16:9";
  const resolution = opts.resolution || "4K";

  console.log(`[image] ${model} ${resolution} ${aspect}\n        "${prompt}"`);
  const res = await fetch(`${API_BASE}/image/generate`, {
    method: "POST",
    headers: authHeaders(key),
    body: JSON.stringify({
      model,
      prompt,
      negative_prompt: NEGATIVE,
      aspect_ratio: aspect,
      resolution,
      format: "png",
      safe_mode: false,
      embed_exif_metadata: true,
    }),
  });
  if (!res.ok) throw new Error(`image/generate ${res.status}: ${(await res.text()).slice(0, 400)}`);
  const json = await res.json();
  const b64 = json.images?.[0];
  if (!b64) throw new Error("image/generate returned no images");
  ensureDir(out);
  fs.writeFileSync(out, Buffer.from(b64, "base64"));
  console.log(`[image] saved ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
}

// ---- image -> video --------------------------------------------------------
async function generateVideo(key, opts) {
  const imagePath = resolveOut(opts.image || "public/agentic/IMG1-hero.png");
  if (!fs.existsSync(imagePath)) throw new Error(`source image missing at ${imagePath}`);
  const prompt = opts.prompt || "the scene comes gently alive, slow cinematic camera push, photoreal";
  const out = resolveOut(opts.out || "public/agentic/clips/s5-action.mp4");
  const model = opts.model || DEFAULT_VIDEO_MODEL;
  const aspect = opts.aspect || "16:9";
  const resolution = opts.resolution || "1080p";
  const duration = opts.duration || "5s";

  const b64 = fs.readFileSync(imagePath).toString("base64");
  const imageUrl = `data:image/png;base64,${b64}`;

  console.log(`[video] ${model} ${resolution} ${duration} ${aspect}\n        from ${path.relative(ROOT, imagePath)}\n        "${prompt}"`);
  const queueRes = await fetch(`${API_BASE}/video/queue`, {
    method: "POST",
    headers: authHeaders(key),
    body: JSON.stringify({
      model,
      prompt,
      negative_prompt: NEGATIVE,
      image_url: imageUrl,
      duration,
      aspect_ratio: aspect,
      resolution,
      audio: false,
    }),
  });
  if (!queueRes.ok) throw new Error(`video/queue ${queueRes.status}: ${(await queueRes.text()).slice(0, 400)}`);
  const { queue_id, model: qModel, download_url } = await queueRes.json();
  console.log(`[video] queued ${queue_id} — polling (this can take several minutes)…`);

  const poll = 10_000;
  const deadline = Date.now() + 30 * 60_000;
  let errors = 0;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${API_BASE}/video/retrieve`, {
        method: "POST",
        headers: authHeaders(key),
        body: JSON.stringify({ model: qModel, queue_id, delete_media_on_completion: false }),
      });
      errors = 0;
      const ct = r.headers.get("content-type") ?? "";
      if (ct.startsWith("video/") || ct.includes("octet-stream")) {
        ensureDir(out);
        fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
        return finishVideo(out);
      }
      const body = await r.json();
      const elapsed = Math.round((body.execution_duration ?? 0) / 1000);
      console.log(`[video] ${body.status} ${elapsed}s`);
      if (body.status === "COMPLETED" && download_url) {
        const v = await fetch(download_url);
        ensureDir(out);
        fs.writeFileSync(out, Buffer.from(await v.arrayBuffer()));
        return finishVideo(out);
      }
      if (body.status === "FAILED") throw new Error("server reported FAILED");
    } catch (e) {
      if (++errors >= 3) throw e;
      await sleep(poll * 2);
      continue;
    }
    await sleep(poll);
  }
  throw new Error("timed out waiting for video");
}

function finishVideo(out) {
  console.log(`[video] saved ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
}

// ---- main ------------------------------------------------------------------
async function main() {
  const { cmd, opts } = parseArgs(process.argv.slice(2));
  if (cmd !== "image" && cmd !== "video") {
    console.log("Usage: node scripts/generate-assets.mjs <image|video> [--prompt ...] [--out ...]\n       See the header of this file for full options.");
    process.exit(cmd ? 1 : 0);
  }
  const key = loadKey();
  if (cmd === "image") await generateImage(key, opts);
  else await generateVideo(key, opts);
  console.log("\nDone. Open the studio with `npm run studio`.");
}

main().catch((e) => {
  console.error("\nERROR:", e.message);
  process.exit(1);
});
