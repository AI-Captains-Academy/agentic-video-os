#!/usr/bin/env node
// gen-venice.mjs — one-time generation of the Venice half of the sound library.
//
//   node sound/scripts/gen-venice.mjs --quote             # price every item, spend nothing
//   node sound/scripts/gen-venice.mjs                     # quote → budget gate → queue → poll → save
//   node sound/scripts/gen-venice.mjs --only=v-pop-bubble --force
//   node sound/scripts/gen-venice.mjs --budget=3
//
// Specs: sound/specs/venice.json. Output: sound/raw/<id>.<ext>. Ledger: sound/raw/ledger.json
// (what was spent, when, for which id). Items already on disk are skipped (no double spend)
// unless --force. Then run build-library.mjs to normalize into sound/library/.
// Key: VENICE_API_KEY from env, else a gitignored .env at the workspace root. Never printed.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SOUND = join(here, "..");
const ROOT = join(SOUND, "..");
const RAW = join(SOUND, "raw");
const API = "https://api.venice.ai/api/v1";
mkdirSync(RAW, { recursive: true });

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const specs = JSON.parse(readFileSync(join(SOUND, "specs/venice.json"), "utf8"));
const BUDGET = +(args.budget ?? specs.budgetUsd ?? 5);

function key() {
  if (process.env.VENICE_API_KEY && process.env.VENICE_API_KEY.length > 20) return process.env.VENICE_API_KEY;
  const p = join(ROOT, ".env");
  if (existsSync(p)) {
    const line = readFileSync(p, "utf8").split("\n").find((l) => l.startsWith("VENICE_API_KEY="));
    const v = line?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
    if (v && v.length > 20) return v;
  }
  throw new Error("VENICE_API_KEY missing (set it in env or a gitignored .env at the workspace root)");
}
const KEY = key();
const H = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const post = (path, body) => fetch(API + path, { method: "POST", headers: H, body: JSON.stringify(body) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ledgerPath = join(RAW, "ledger.json");
const ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, "utf8")) : { spentUsd: 0, items: [] };
const onDisk = (id) => readdirSync(RAW).some((f) => f.startsWith(id + ".") && !f.endsWith(".json"));

let items = specs.items;
if (args.only) { const s = new Set(String(args.only).split(",")); items = items.filter((i) => s.has(i.id)); }
if (!args.force) items = items.filter((i) => !onDisk(i.id));

// 1) quote everything
let total = 0;
for (const it of items) {
  const r = await post("/audio/quote", { model: it.model, duration_seconds: it.dur });
  const j = await r.json();
  if (!r.ok || j.quote == null) throw new Error(`quote failed for ${it.id}: ${JSON.stringify(j)}`);
  it._quote = j.quote; total += j.quote;
  console.log(`quote  ${it.id.padEnd(18)} ${it.model.padEnd(28)} ${String(it.dur).padStart(2)}s  $${j.quote.toFixed(3)}`);
}
console.log(`\n${items.length} items · quoted total $${total.toFixed(3)} · already spent $${ledger.spentUsd.toFixed(3)} · budget $${BUDGET}`);
if (args.quote) process.exit(0);
if (ledger.spentUsd + total > BUDGET) { console.error(`STOP: would exceed budget ($${(ledger.spentUsd + total).toFixed(2)} > $${BUDGET}). Use --only or raise --budget.`); process.exit(1); }
if (!items.length) { console.log("nothing to generate (all on disk). --force to regenerate."); process.exit(0); }

// 2) queue all (parallel), then poll all
async function run(it) {
  const body = { model: it.model, prompt: it.prompt, duration_seconds: it.dur };
  if (it.instrumental) body.force_instrumental = true;
  const q = await post("/audio/queue", body);
  const qj = await q.json();
  if (!q.ok || !qj.queue_id) throw new Error(`queue failed for ${it.id}: ${JSON.stringify(qj)}`);
  const t0 = Date.now();
  for (let i = 0; i < 120; i++) {
    await sleep(i === 0 ? 2500 : 2500);
    const r = await post("/audio/retrieve", { model: it.model, queue_id: qj.queue_id, delete_media_on_completion: true });
    const ct = r.headers.get("content-type") || "";
    if (ct.startsWith("audio/") || ct.includes("octet-stream")) {
      const ext = ct.includes("wav") ? "wav" : ct.includes("mp4") || ct.includes("m4a") ? "m4a" : "mp3";
      const buf = Buffer.from(await r.arrayBuffer());
      writeFileSync(join(RAW, `${it.id}.${ext}`), buf);
      ledger.spentUsd = +(ledger.spentUsd + it._quote).toFixed(4);
      ledger.items.push({ id: it.id, model: it.model, dur: it.dur, usd: it._quote, at: new Date().toISOString(), bytes: buf.length });
      writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
      console.log(`saved  ${it.id}.${ext}  (${(buf.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      return;
    }
    const j = await r.json().catch(() => ({}));
    if (j.status && j.status !== "PROCESSING" && j.status !== "QUEUED") throw new Error(`${it.id}: status ${j.status} ${JSON.stringify(j)}`);
    if (j.error) throw new Error(`${it.id}: ${JSON.stringify(j)}`);
  }
  throw new Error(`${it.id}: timed out`);
}
const results = await Promise.allSettled(items.map((it, i) => sleep(i * 400).then(() => run(it))));
const bad = results.filter((r) => r.status === "rejected");
for (const b of bad) console.error("FAILED:", b.reason?.message || b.reason);
console.log(`\ndone · spent this run ≈ $${items.filter((it, i) => results[i].status === "fulfilled").reduce((s, it) => s + it._quote, 0).toFixed(3)} · ledger total $${ledger.spentUsd.toFixed(3)}`);
console.log("next: node sound/scripts/build-library.mjs");
process.exit(bad.length ? 1 : 0);
