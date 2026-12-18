#!/usr/bin/env node
// remotion-skills.mjs — installs Remotion's own agent skills into .claude/skills/remotion-*/, straight from Remotion.
//
//   node tools/remotion-skills.mjs        (npm run setup runs it; run it again to refresh them)
//
// Why not ship them in this repo: they are part of Remotion (@remotion/skills), under the Remotion License,
// not this repo's MIT License. So each user installs them from remotion-dev/skills, as `npx remotion skills add`
// does, with the same pinned installer (skills@1.5.26). .gitignore keeps them, and skills-lock.json, out of git.
// The installer's usage tracking is turned off (DO_NOT_TRACK, DISABLE_TELEMETRY).
// If the install fails (offline, GitHub down), it says so and exits 0: the studio works without these skills.

import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARGS = ["--yes", "--loglevel=error", "skills@1.5.26", "add", "remotion-dev/skills",
  "--project", "--agent", "claude-code", "--skill", "*", "--copy", "--yes"];

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const run = spawnSync(npx, ARGS, {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, DO_NOT_TRACK: "1", DISABLE_TELEMETRY: "1" },
  shell: process.platform === "win32",
});

if (run.status === 0) {
  console.log("Remotion's agent skills are in .claude/skills/remotion-*/ (Remotion License; not part of this repo).");
} else {
  console.warn(`Remotion's agent skills did not install (exit ${run.status ?? run.error?.code}). The studio still works.`);
  console.warn("To try again later: node tools/remotion-skills.mjs");
}
