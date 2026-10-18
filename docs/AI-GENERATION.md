# AI Generation — Venice Media From The Workspace

The workspace can generate media with the [Venice API](https://venice.ai) (private, uncensored inference). The key comes from `VENICE_API_KEY` in the environment or the gitignored `.env` at the workspace root. **Never print or commit the key.**

## What Exists Here

| Tool | What it does |
| --- | --- |
| `sound/scripts/gen-venice.mjs` | Generate SFX/stings (ElevenLabs SFX ~$0.01, Stable Audio $0.19, ElevenLabs Music $0.69/60 s). Quote first (`--quote`), budget-gated by `sound/specs/venice.json`, spends logged in `sound/raw/ledger.json`. |
| `remotion/scripts/generate-assets.mjs` | Generate an image, or an image-to-video clip (quote → queue → poll → save into `public/`). |
| `.claude/skills/render-review/` | Uses a cheap Venice vision model for layout QA of rendered frames. |

## Venice Video Generation (Recipe)

For text-to-video / image-to-video clips (e.g. atmospheric b-roll plates to composite under kit motion), follow the async pattern in `remotion/scripts/generate-assets.mjs`:

1. **Quote:** `POST /video/quote` with model, duration, resolution. Never queue without a quote.
2. **Queue:** `POST /video/queue` with the quote id.
3. **Poll:** `GET /video/retrieve?id=…` until `status: "complete"` (polls every 10 s; video takes minutes).
4. **Save** into `remotion/public/` (Remotion) or `hyperframes/assets/` (HyperFrames) and reference like any local media.

Models and prices move — check `GET /models?type=video` before quoting. Log any spend in `sound/raw/ledger.json` (same ledger as audio) so costs stay auditable.

## Rules

- Quote first. Stay inside budget. Log every spend.
- Generated media lands in the project folders, never in `media/` (that library is yours, agent-read-only).
- Prefer kit-drawn motion for UI/diagram content; AI video for organic texture only. Keep prompts original (no artist names, no brand names).
- If the Venice skills (`venice-video`, `venice-image-generate`, …) are installed globally, prefer them for one-off exploration; the scripts here are the reproducible, budget-gated path.
