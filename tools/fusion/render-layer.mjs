// M6: render a HyperFrames layer clip (a character layer alone, transparent) to the ProRes 4444 movie a Fusion shot loads.
//
//   node tools/fusion/render-layer.mjs <hyperframes clip dir> --out <file.mov> [--frames N] [--keep-raw]
//
// Steps (each one measured in M6, docs/FUSION.md "Character Layers"):
//   1. hyperframes render --format mov --fps 24000/1001 --resolution landscape-4k (ProRes 4444, alpha)
//   2. drop the audio track (the layer's sounds go into the SHOT sheet: place-shot.mjs copies them as "<Layer>.<cue>")
//   3. re-encode BT.601 → BT.709 and tag it: HyperFrames writes an UNTAGGED movie with the 601 matrix; Resolve reads an
//      untagged UHD movie as Rec.709, so the character's body came out 13/255 too dark in green
//   4. --frames N: pad with transparent frames to N (a layer that rides the timeline item must be at least as long as
//      the shot: the item's comp range is the movie's length)
//   5. verify: frame count, the first and last frame fully transparent, colours vs a 601 decode (= Chrome)
// The clip's beats.json must have fps 23.976… and "layer": { "frames": <content frames>, "baseline": [x, y] }.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const clip = args.find((a, i) => !a.startsWith("--") && !(i > 0 && ["--out", "--frames"].includes(args[i - 1])));
if (!clip || !opt("--out")) { console.error("usage: render-layer.mjs <clip dir> --out <file.mov> [--frames N]"); process.exit(2); }
const dir = resolve(clip), out = resolve(opt("--out"));
const sheet = JSON.parse(readFileSync(join(dir, "beats.json"), "utf8"));
if (Math.abs(sheet.fps - 24000 / 1001) > 1e-3) { console.error(`beats.json fps ${sheet.fps}: a layer for a 23.976 timeline must be authored at 24000/1001`); process.exit(2); }
const content = sheet.layer?.frames ?? Math.round(sheet.duration * sheet.fps);
const pad = opt("--frames") != null ? +opt("--frames") : content;
if (pad < content) { console.error(`--frames ${pad} is shorter than the layer (${content})`); process.exit(2); }
mkdirSync(dirname(out), { recursive: true });
const tmp = out.replace(/\.mov$/, "") + ".tmp";
mkdirSync(tmp, { recursive: true });
const raw = join(tmp, "raw.mov");
const run = (cmd, a, o = {}) => { const r = spawnSync(cmd, a, { encoding: "utf8", ...o }); if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); } return r.stdout; };

console.log(`▸ render ${relative(root, dir)} (mov, 4K, 24000/1001)`);
run("npx", ["--yes", "hyperframes@0.8.150", "render", dir, "-o", raw, "--format", "mov", "--fps", "24000/1001", "--resolution", "landscape-4k", "--quiet"], { cwd: join(root, "hyperframes"), env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1" } });
const probe = (f) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=nb_frames,width,height,pix_fmt,r_frame_rate,color_space", "-of", "json", f], { encoding: "utf8" })).streams[0];
const p0 = probe(raw);
if (+p0.nb_frames !== content) console.warn(`warn: the render has ${p0.nb_frames} frames, the layer sheet says ${content}`);

console.log(`▸ 601 → 709 (tagged), no audio${pad > +p0.nb_frames ? `, pad to ${pad} frames` : ""}`);
const vf = [
  "scale=in_color_matrix=bt601:in_range=tv,format=rgba64le",
  pad > +p0.nb_frames ? `tpad=stop=${pad - +p0.nb_frames}:stop_mode=add:color=black@0.0` : null,
  "scale=out_color_matrix=bt709:out_range=tv,format=yuva444p12le",
  "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
].filter(Boolean).join(",");
run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-map", "0:v", "-vf", vf, "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p12le", "-vendor", "apl0", "-frames:v", String(pad), out]);

// ---- verify ----
const p1 = probe(out);
const check = join(tmp, "check.py");
const py = `
import subprocess, numpy as np, sys
def frame(f, n, matrix):
    raw = subprocess.run(["ffmpeg","-v","error","-i",f,"-vf",f"select=eq(n\\\\,{n}),scale=in_color_matrix={matrix},format=rgba","-vsync","0","-f","rawvideo","-"],capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(2160,3840,4).astype(float)
out, raw, last, mid = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
a0 = frame(out, 0, "bt709")[...,3].max(); a1 = frame(out, last, "bt709")[...,3].max()
A = frame(raw, mid, "bt601"); B = frame(out, mid, "bt709"); m = A[...,3] > 3
d = np.abs(A[...,:3] - B[...,:3])[m].max() if m.any() else 0
print(f"{a0:.0f} {a1:.0f} {d:.1f} {int(m.sum())}")
`;
writeFileSync(check, py);
// a frame where the layer is busy: 8 frames after the second sound cue (or the middle)
const snd = sheet.cues.filter((c) => c.sfx || c.sting);
const mid = Math.min(content - 1, snd.length > 1 ? Math.round(snd[1].t * sheet.fps) + 8 : Math.floor(content / 2));
const [a0, a1, dmax, px] = run("python3", [check, out, raw, String(pad - 1), String(mid)]).trim().split(" ").map(Number);
const ok = +p1.nb_frames === pad && p1.color_space === "bt709" && a0 === 0 && a1 === 0 && dmax <= 3 && px > 0;
console.log(`  ${relative(root, out)}: ${p1.nb_frames} frames ${p1.width}x${p1.height} ${p1.pix_fmt} ${p1.r_frame_rate} ${p1.color_space}`);
console.log(`  first / last frame alpha max ${a0} / ${a1} (must be 0) · colour vs the 601 decode at f${mid}: max ${dmax}/255 over ${px} px`);
if (!args.includes("--keep-raw")) rmSync(tmp, { recursive: true, force: true });
console.log(ok ? "  ok" : "  ✗ check failed");
process.exit(ok ? 0 : 1);
