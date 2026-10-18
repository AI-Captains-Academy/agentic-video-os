# video-os-remotion

The Remotion side of the agentic video workspace. Read `AGENTS.md` (this folder) and `../AGENTS.md` (the workspace) first.

```bash
npm ci
npm run studio     # http://localhost:3000
npm run render     # silent render of the Example comp -> out/example.mp4
```

Full pipeline (from the workspace root): `node ../tools/broll.mjs remotion Example src/example.beats.json --scale=0.5`
