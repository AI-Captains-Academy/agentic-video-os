#!/usr/bin/env node
// strip-meta.mjs — removes metadata from delivered media, in place. The picture and the sound do not change.
//
//   node tools/strip-meta.mjs <file> [more files…]
//
// .mp4 .mov .m4v  ffmpeg stream copy without global, stream, or chapter metadata and without the encoder tag
// .png            drops the text, time, physical-size, and EXIF chunks (tEXt zTXt iTXt tIME pHYs eXIf);
//                 colour chunks (sRGB gAMA cHRM iCCP) stay, so the picture looks the same
// Why: some platforms reject uploads that carry metadata, and metadata can leak names, paths, and times.
// tools/broll.mjs runs this on every delivered .mp4 unless you pass --keep-meta.

import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DROP = new Set(["tEXt", "zTXt", "iTXt", "tIME", "pHYs", "eXIf"]);
const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function stripPng(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIG)) throw new Error("not a PNG");
  const keep = [SIG], dropped = [];
  for (let at = 8; at < buf.length;) {
    if (at + 12 > buf.length) throw new Error("truncated PNG chunk");
    const len = buf.readUInt32BE(at), type = buf.toString("latin1", at + 4, at + 8), end = at + 12 + len;
    if (end > buf.length) throw new Error(`truncated ${type} chunk`);
    if (DROP.has(type)) dropped.push(type); else keep.push(buf.subarray(at, end));
    at = end;
    if (type === "IEND") break;
  }
  return { out: Buffer.concat(keep), dropped };
}

export function stripVideo(file) {
  const tmp = `${file}.strip${extname(file)}`;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-map", "0", "-c", "copy",
    "-map_metadata", "-1", "-map_metadata:s", "-1", "-map_chapters", "-1",
    "-fflags", "+bitexact", "-movflags", "+faststart", tmp]);
  renameSync(tmp, file);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error("usage: strip-meta.mjs <file> [more files…]"); process.exit(2); }
  let failed = 0;
  for (const f of files) {
    const ext = extname(f).toLowerCase();
    try {
      if ([".mp4", ".mov", ".m4v"].includes(ext)) { stripVideo(f); console.log(`✓ ${f} — metadata removed`); }
      else if (ext === ".png") {
        const { out, dropped } = stripPng(readFileSync(f));
        writeFileSync(f, out);
        console.log(`✓ ${f} — ${dropped.length ? `dropped ${dropped.join(", ")}` : "no metadata chunks"}`);
      } else { console.log(`· ${f} — skipped (only .mp4 .mov .m4v .png)`); }
    } catch (e) {
      failed++;
      rmSync(`${f}.strip${ext}`, { force: true });
      console.error(`✗ ${f} — ${String(e.message || e).split("\n")[0]}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
