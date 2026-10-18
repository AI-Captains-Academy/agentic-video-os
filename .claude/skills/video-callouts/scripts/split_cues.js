// split_cues.js — split a master cues.json into one JSON per callout/plan, each
// retimed to local time with pre/post handles, + a _manifest.json with timecodes.
// Usage: node split_cues.js <master-cues.json> <out-dir> [preSec=0.3] [postSec=0.5]
const fs = require('fs'), path = require('path');
const master = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = process.argv[3];
const PRE = parseFloat(process.argv[4] ?? '0.3'), POST = parseFloat(process.argv[5] ?? '0.5');
fs.mkdirSync(OUT, { recursive: true });
const items = [];
for (const c of master.cues || []) items.push({ type: 'cue', srcIn: c.inSec, srcOut: c.outSec, data: c });
for (const p of master.plans || []) items.push({ type: 'plan', srcIn: p.inSec, srcOut: p.outSec, data: p });
items.sort((a, b) => a.srcIn - b.srcIn);
const manifest = [];
items.forEach((it, i) => {
  const clipStart = Math.max(0, it.srcIn - PRE), clipEnd = it.srcOut + POST, dur = clipEnd - clipStart, shift = -clipStart;
  let json;
  if (it.type === 'cue') json = { fps: 30, cues: [{ ...it.data, inSec: +(it.data.inSec + shift).toFixed(3), outSec: +(it.data.outSec + shift).toFixed(3) }], plans: [] };
  else json = { fps: 30, cues: [], plans: [{ ...it.data, inSec: +(it.data.inSec + shift).toFixed(3), outSec: +(it.data.outSec + shift).toFixed(3), steps: it.data.steps.map(s => ({ ...s, revealSec: +(s.revealSec + shift).toFixed(3) })) }] };
  const label = it.type === 'plan' ? 'plan-' + (it.data.title || 'panel').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : it.data.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
  const name = `${String(i + 1).padStart(2, '0')}-${label}`;
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(json, null, 2));
  manifest.push({ name, type: it.type, style: it.data.style || 'plan', anchor: it.data.anchor,
    timelineInSec: +clipStart.toFixed(3), timelineOutSec: +clipEnd.toFixed(3), durSec: +dur.toFixed(3),
    inFrame: Math.round(clipStart * 30), durFrames: Math.round(dur * 30) });
});
fs.writeFileSync(path.join(OUT, '_manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`split ${items.length} items -> ${OUT}`);
