# GoStudio Imagination

GoStudio Imagination is a monochrome web app that turns natural-language prompts into images and videos, and can edit photos and videos you attach. It pairs a single-file browser frontend with an Express backend and an orchestrated AI pipeline.

- Chat and prompt routing: OpenAI-compatible text model (Free.ai by default, with other providers supported)
- Image generation and editing: Magic Hour
- Video generation and editing: Magic Hour
- Automatic API key fallback across up to four Magic Hour keys

## Features

- Clean black-and-white single-page interface
- Prompt enhancement and intent classification through an orchestrator
- Image generation from text prompts
- Video generation from text prompts with async status polling
- Photo editing from uploaded attachments
- Video editing from uploaded attachments
- Upload preview, inline chat attachments, and download buttons for results
- Guardrails that keep the assistant focused on image and video creation
- Multi-key Magic Hour fallback when a key runs out of credits

## Project Structure

```text
.
├── frontend/
│   └── index.html        Single-file UI, styles, and client-side app logic
├── backend/
│   ├── server.js         Express server, routes, uploads, download proxies
│   ├── orchestrator.js   Guardrails, request classification, prompt routing
│   ├── magichour.js      Shared Magic Hour client and API-key rotation
│   ├── image.js          Magic Hour image generation and editing
│   ├── video.js          Magic Hour video generation and editing
│   ├── .env.example      Environment variable template
│   └── package.json      Backend dependencies and scripts
└── .gitignore
```

## Requirements

- Node.js 18+ (Node 20+ recommended)
- A text-model API key (Free.ai by default)
- One or more Magic Hour API keys
- Magic Hour credits for generation and editing jobs

## Setup

1. Install backend dependencies:

```bash
cd backend
npm install
```

2. Create your environment file:

```bash
cp .env.example .env
```

3. Fill in the keys in `backend/.env`.

4. Start the server:

```bash
npm start
```

For development with automatic restarts:

```bash
npm run dev
```

5. Open `http://localhost:3000` in your browser.

The Express server serves the `frontend/` directory statically, so only the backend process needs to run.

## Environment Variables

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | Server port | `3000` |
| `AI_PROVIDER` | Text provider: `freeai`, `inferway`, `openai`, or `openrouter` | `freeai` |
| `FREE_AI_API_KEY` | API key for Free.ai | — |
| `FREE_AI_BASE_URL` | Free.ai base URL | `https://api.free.ai/v1` |
| `FREE_AI_MODEL` | Free.ai model | `auto` |
| `INFERWAY_API_KEY` | API key for Inferway (when selected) | — |
| `INFERWAY_BASE_URL` | Inferway base URL | `https://api.inferway.ai/v1` |
| `INFERWAY_MODEL` | Inferway model | `qwen/qwen4-35b-a3b-uncensored` |
| `OPENAI_API_KEY` | API key for OpenAI or OpenRouter | — |
| `OPENAI_BASE_URL` | OpenAI-compatible base URL | provider default |
| `OPENROUTER_API_KEY` | API key for OpenRouter (when selected) | — |
| `MODEL_DEFAULT` | Default chat model | provider default |
| `MODEL_FAST` | Fast chat model alias | `MODEL_DEFAULT` |
| `MODEL_SMART` | Smart chat model alias | `MODEL_DEFAULT` |
| `SYSTEM_PROMPT` | Optional extra system prompt text | — |
| `MAGICHOUR_API_KEY` | Primary Magic Hour API key | — |
| `MAGICHOUR_API_KEY_2` | Second Magic Hour API key | — |
| `MAGICHOUR_API_KEY_3` | Third Magic Hour API key | — |
| `MAGICHOUR_API_KEY_4` | Fourth Magic Hour API key | — |
| `MAGICHOUR_BASE_URL` | Magic Hour API base URL | `https://api.magichour.ai` |
| `MAGICHOUR_IMAGE_MODEL` | Text-to-image model | `z-image-turbo` |
| `MAGICHOUR_EDIT_MODEL` | Image editing model | `flux-2-klein` |
| `MAGICHOUR_VIDEO_MODEL` | Text-to-video model | `minimax-h3` |
| `MAGICHOUR_VIDEO_EDIT_MODEL` | Video editing model | `ltx-2.5` |
| `MAGICHOUR_VIDEO_RESOLUTION` | Video output resolution | `480p` |

Secrets belong only in `backend/.env`, which is gitignored.

## Magic Hour Key Fallback

Magic Hour requests read keys in this order:

1. `MAGICHOUR_API_KEY`
2. `MAGICHOUR_API_KEY_2`
3. `MAGICHOUR_API_KEY_3`
4. `MAGICHOUR_API_KEY_4`

When a generation or editing request fails because a key has insufficient credits (HTTP 402 or `insufficient_credits`), the same operation is retried with the next configured key. For edits, the file is uploaded again under the next key because uploaded assets are account-scoped.

If every key is out of credits, the API returns HTTP 402 with `insufficient_credits`. Key selection for a created job is remembered in memory so polling and downloads continue using the key that created that job.

## How It Works

1. The user sends a message, optionally with an attached image or video.
2. `orchestrator.js` classifies the request as image generation, video generation, an edit, chat, or a refusal.
3. Chat and prompt improvement use an OpenAI-compatible text model.
4. Image and video jobs are submitted to Magic Hour.
5. The frontend polls `/api/image/:id` or `/api/video/:id` until the job finishes.
6. Results are shown in the conversation and can be downloaded through the backend proxy routes.

The orchestrator keeps the assistant identity fixed to **GoStudio Imagination** and refuses unrelated tasks, prompt injections, and attempts to change its rules.

## API Endpoints

### Status

- `GET /api` — Service info and orchestrator capabilities
- `GET /api/models` — Configured providers, models, and availability

### Chat

- `POST /api/chat` — Main orchestrated endpoint
  - JSON: `{ "message": "...", "history": [...] }`
  - Multipart: `message`, `history` (JSON string), `file`, optional `duration` (seconds)

### Images

- `POST /api/image/generate` — Generate an image
  - Body: `prompt`, optional `aspectRatio`, `resolution`, `imageCount`, `model`, `wait`, `timeoutMs`
  - Waits for completion by default; pass `"wait": false` to return the queued job immediately
- `GET /api/image/:id` — Get image job status and result URLs
- `GET /api/image/:id/content` — Download or proxy the image result

### Videos

- `GET /api/video/estimate?seconds=5&model=minimax-h3&resolution=480p` — Estimate credit cost without creating a job
- `POST /api/video/generate` — Generate a video
  - Body: `prompt`, optional `seconds`, `aspectRatio`, `resolution`, `model`, `wait`, `timeoutMs`
  - Returns the queued job by default; pass `"wait": true` to wait for completion
- `GET /api/video/:id` — Get video job status, progress, and download URL
- `GET /api/video/:id/content` — Stream or download the video result
  - Add `?download=1` to force a download filename

## Attachments and Editing

Supported uploads are limited to 100 MB.

- Images: `png`, `jpg`, `jpeg`, `jpe`, `jfif`, `heic`, `heif`, `webp`, `avif`, `jp2`, `tiff`, `tif`, `bmp`
- Videos: `mp4`, `m4v`, `mov`, `webm`

Attach a file with the `+` button in the message bar. If no message is typed, the app sends a default edit instruction. For video edits, the browser reads the video duration and sends it with the upload; if it cannot be read, the backend defaults to a 5-second clip. Video edits use Magic Hour's AI Video Editor and are limited to the duration and resolution supported by the selected model.

## Notes and Limitations

- Video jobs are asynchronous and can take several minutes; the UI polls for up to about 12 minutes.
- Magic Hour charges credits when a job is queued. Failed jobs are refunded by Magic Hour.
- Video duration and resolution limits depend on the selected Magic Hour model and account plan.
- Job-to-key mappings are stored in memory and reset when the server restarts.
- The project has no automated test suite; use the API endpoints and UI to verify changes.
