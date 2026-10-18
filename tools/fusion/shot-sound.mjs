// Shared by place-shot.mjs and sync-from-fusion.mjs: one shot beat sheet → the mixed SFX WAV for A2.
//
// The sheet's cue times are SHOT time (comp frame / fps), so WAV time 0 = comp frame 0 = the carrier's first frame.
// Steps: mix.mjs (hit-aligned, mastered, stems) → sync-check on the mix (per-bus stems) → the −15 dB edit copy.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../", import.meta.url));

/** Mix `beats` into `dir`/<base>.mix.wav, prove it, and write <base>.sfx<gain>dB.wav. Returns paths + the sync summary. */
export function mixShot(beats, dir, base, { editGain = -15, lufs = -16 } = {}) {
  mkdirSync(dir, { recursive: true });
  execFileSync("node", [join(root, "tools/beats.mjs"), beats], { stdio: "pipe" });
  execFileSync("node", [join(root, "sound/scripts/mix.mjs"), beats, `--out=${join(dir, base + ".wav")}`, "--stems", `--lufs=${lufs}`], { stdio: "pipe" });
  const mix = join(dir, `${base}.mix.wav`);
  if (!existsSync(mix)) throw new Error(`mix.mjs wrote no ${mix}`);
  const sc = spawnSync("node", [join(root, "tools/sync-check.mjs"), beats, mix, `--frames=${join(dir, "sync-" + base)}`], { encoding: "utf8" });
  const sync = (sc.stdout.match(/\d+ pass · \d+ fail.*/) || ["(no summary)"])[0].trim();
  const edit = join(dir, `${base}.sfx${editGain}dB.wav`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", mix, "-af", `volume=${editGain}dB`, "-c:a", "pcm_s24le", edit]);
  const secs = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", edit], { encoding: "utf8" }).trim();
  return { mix, edit, secs, sync, syncOk: sc.status === 0, report: join(dir, "sync-" + base, "report.txt") };
}
