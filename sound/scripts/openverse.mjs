#!/usr/bin/env node
// openverse.mjs — find CC-licensed sound effects on Openverse (api.openverse.org) and add them
// to the sound library. No API key needed (anonymous rate limits apply; register a free OAuth
// app at api.openverse.org for more).
//
//   node sound/scripts/openverse.mjs search "whoosh" [--license=cc0,by,by-sa] [--max=8] [--max-dur=6]
//   node sound/scripts/openverse.mjs fetch <openverse-id> --id=my-sound --cat=whoosh [--hit=peak|onset|0.42] [--desc="..."]
//
// fetch downloads the audio to sound/raw/<id>.<ext>, records the item (with license + attribution)
// in sound/specs/openverse.json, then runs build-library.mjs --only=<id> to normalize it into
// sound/library/. CC-BY / CC-BY-SA sounds need attribution in your video's credits or description
// (the manifest entry carries the string). CC0 needs nothing.

import { execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { get } from "node:https";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SOUND = join(here, "..");
const RAW = join(SOUND, "raw");
const SPEC = join(SOUND, "specs", "openverse.json");
const API = "https://api.openverse.org/v1/audio";

const [cmd, ...rest] = process.argv.slice(2);
const args = Object.fromEntries(rest.filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const positional = rest.filter((a) => !a.startsWith("--"));

function getJson(url) {
  return new Promise((res, rej) => get(url, { headers: { "User-Agent": "agentic-video-os (local sound sourcing)" } }, (r) => {
    if (r.statusCode !== 200) return rej(new Error(`HTTP ${r.statusCode} for ${url}`));
    let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } });
  }).on("error", rej));
}
function download(url, dest) {
  return new Promise((res, rej) => get(url, (r) => {
    if ([301, 302, 307, 308].includes(r.statusCode)) return download(r.headers.location, dest).then(res, rej);
    if (r.statusCode !== 200) return rej(new Error(`HTTP ${r.statusCode} downloading ${url}`));
    const f = createWriteStream(dest); r.pipe(f); f.on("finish", () => f.close(res)); f.on("error", rej);
  }).on("error", rej));
}

if (cmd === "search") {
  const q = positional[0];
  if (!q) { console.error('usage: openverse.mjs search "whoosh" [--license=cc0,by] [--max=8] [--max-dur=6]'); process.exit(2); }
  const license = args.license ?? "cc0,by";
  const max = Number(args.max ?? 8);
  const u = `${API}/?q=${encodeURIComponent(q)}&license=${encodeURIComponent(license)}&page_size=${Math.min(20, max * 2)}`;
  const d = await getJson(u);
  let rows = d.results || [];
  if (args["max-dur"]) rows = rows.filter((r) => (r.duration ?? 0) <= Number(args["max-dur"]) * 1000);
  rows = rows.slice(0, max);
  console.log(`${d.result_count} results for "${q}" (license: ${license}). Showing ${rows.length}:\n`);
  rows.forEach((r, i) => {
    console.log(`${String(i + 1).padStart(2)}. ${r.id}`);
    console.log(`    "${r.title}" by ${r.creator ?? "?"} · ${(r.license ?? "").toUpperCase()} · ${(((r.duration ?? 0) / 1000)).toFixed(1)}s · ${r.source ?? ""}`);
    console.log(`    ${r.foreign_landing_url}`);
  });
  console.log(`\nAdd one: node sound/scripts/openverse.mjs fetch <id> --id=<library-id> --cat=<ui|pop|whoosh|impact|riser|sparkle|foley|ambience|sting> [--hit=peak|onset|<sec>]`);
} else if (cmd === "fetch") {
  const ovId = positional[0];
  const id = args.id;
  if (!ovId || !id || !args.cat) { console.error("usage: openverse.mjs fetch <openverse-id> --id=<library-id> --cat=<category> [--hit=peak|onset|<sec>] [--desc=\"...\"]"); process.exit(2); }
  const r = await getJson(`${API}/${ovId}/`);
  const ext = (r.url.match(/\.(mp3|wav|ogg|flac|m4a|aac)(\?|$)/i) || [null, "mp3"])[1];
  mkdirSync(RAW, { recursive: true });
  const dest = join(RAW, `${id}.${ext.toLowerCase()}`);
  await download(r.url, dest);
  const hit = args.hit == null ? "onset" : isNaN(Number(args.hit)) ? args.hit : Number(args.hit);
  const spec = existsSync(SPEC) ? JSON.parse(readFileSync(SPEC, "utf8")) : { note: "Sounds sourced from Openverse (CC-licensed). fetch via sound/scripts/openverse.mjs. license+attribution ride into library/manifest.json — CC-BY works need a credit line.", items: [] };
  spec.items = spec.items.filter((x) => x.id !== id);
  spec.items.push({
    id, cat: args.cat, hit, desc: args.desc ?? r.title ?? id,
    license: r.license, attribution: `"${r.title}" by ${r.creator ?? "unknown"} — ${r.license?.toUpperCase()} — ${r.foreign_landing_url}`,
    openverseId: r.id,
  });
  mkdirSync(dirname(SPEC), { recursive: true });
  writeFileSync(SPEC, JSON.stringify(spec, null, 2) + "\n");
  console.log(`downloaded → ${dest}\nspec updated → ${SPEC} (${r.license?.toUpperCase()}${r.license === "cc0" ? ", no attribution needed" : ", attribution required — see manifest"})`);
  execFileSync("node", [join(here, "build-library.mjs"), `--only=${id}`, "--raw-only"], { stdio: "inherit" });
} else {
  console.error("usage: openverse.mjs search <query> | openverse.mjs fetch <openverse-id> --id=… --cat=…");
  process.exit(2);
}
