// M3 offline check: every recipe-port comp, evaluated in a Lua VM (fengari) at its sample frames, against the JS
// recipe drawn at the same time (BK.fusion.portAt → the generic translator). The check itself is offline.mjs.
//   FENGARI=<dir with node_modules/fengari> node tools/fusion/m3-offline.mjs [case]
import * as BK from "../../kit/dist/bk.mjs";
import { CASES, EDITS, FPS, DUR, caseNode, caseAt } from "./m3-cases.mjs";
import { checkComp, loadLua } from "./offline.mjs";

const F = BK.fusion;
const only = process.argv[2];
if (!loadLua()) { console.error("fengari not found: set FENGARI=<dir with node_modules/fengari>"); process.exit(2); }

let bad = 0;
const runs = [
  ...Object.entries(CASES).map(([id, c]) => ({ id, c, comp: c, set: {}, sample: c.sample })),
  ...Object.entries(EDITS).map(([id, e]) => { const c = structuredClone(CASES[e.base]); e.patch(c); return { id, c, comp: CASES[e.base], set: e.set, sample: e.sample }; }),
];
for (const r of runs) {
  if (only && r.id !== only) continue;
  const fr = F.toFusion(caseNode(r.comp), { name: "M3_" + r.id, duration: DUR, fps: FPS, motion: false });
  const res = checkComp({ F, group: fr.group, jsAt: (f) => caseAt(r.c, f / FPS), sample: r.sample, set: r.set, duration: DUR });
  if (!res.ok) bad++;
  console.log(`${r.id.padEnd(8)} ${res.ok ? "ok  " : "FAIL"}  ` + Object.entries(res.worst).map(([k, v]) => `${k} ${v.v.toFixed(3)}`).join(" · "));
  for (const v of res.fails) console.log(`    over: ${v.k} ${v.v.toFixed(3)} @f${v.f} (${v.what})`);
  for (const m of res.miss.slice(0, 4)) console.log("    " + m);
}
process.exit(bad ? 1 : 0);
