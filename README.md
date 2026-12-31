# GoStudio Imagination

<p align="center">
  <strong>Turn ideas into images and videos — then refine them with natural language.</strong>
</p>

<p align="center">
  <a href="https://gostudio-imagination.onrender.com/"><img src="https://img.shields.io/badge/🚀_Open_Live_App-Try_GoStudio-111111?style=for-the-badge" alt="Open GoStudio Imagination"></a>
  <a href="https://github.com/rnaveenpatil/gostudio-imagination"><img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="Source code"></a>
</p>

<p align="center">
  <em>Live application deployed on Render</em>
</p>

---

GoStudio Imagination is an AI-powered creative web application. Describe what you want in plain English, and the app routes your request to an image or video workflow. You can also upload an existing image or video and ask the AI to edit it.

The project combines a lightweight web interface, an LLM-powered orchestrator, and Magic Hour's media-generation APIs.

## ✨ What you can do

| Capability | What it means |
| --- | --- |
| **Text-to-image** | Describe a scene and generate an image from your prompt. |
| **Text-to-video** | Describe a scene and generate a video clip. |
| **Image editing** | Upload a photo and request changes such as background, lighting, colours, or objects. |
| **Video editing** | Upload a video and describe the changes you want. |
| **Prompt enhancement** | The text model rewrites short requests into clearer prompts for the media model. |
| **Conversational workflow** | Use natural language to describe the task and clarify what should change. |
| **Automatic API-key fallback** | Try another configured Magic Hour key when the current key is rejected for supported account or credit errors. |

## 🖼️ Screenshots

### Application

![GoStudio Imagination application screenshot](assets/Screenshot%20From%202026-12-31%2020-59-47.png)

### Generated image examples

<p align="center">
  <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example 1" width="48%">
  <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example 2" width="48%">
</p>

## 🧠 How the AI pipeline works

The application uses an **orchestrator**: a piece of backend logic that decides which AI workflow should handle the user's request.

```text
User prompt / uploaded media
            |
            v
      Express backend
            |
            v
       Orchestrator
            |
      +-----+------+
      |            |
      v            v
 Text-model     Request type
 analysis       and routing
      |            |
      +-----+------+
            |
            v
    Prompt enhancement
            |
            v
       Magic Hour API
       /           \
   Image jobs     Video jobs
       \           /
            |
            v
    Poll job status
            |
            v
     Show result in UI
```

### 1. Request understanding and orchestration

The backend uses the **Vercel AI SDK** packages (`ai` and `@ai-sdk/openai`) to call an OpenAI-compatible text-model API.

The orchestrator:
- Reads the latest request and relevant conversation history.
- Determines whether the user wants image generation, video generation, image editing, video editing, or a short in-scope response.
- Enhances media prompts before sending them to the generation/editing service.
- Applies scope and prompt-injection guardrails.

**Important architecture note:** This repository currently uses the Vercel AI SDK with an OpenAI-compatible provider adapter. It does **not** currently include or call the fal.ai SDK. The media generation and editing requests in this codebase are sent to Magic Hour.

### 2. Text model — Free.ai

Free.ai is the default text-model provider in the environment configuration.

- **Base URL:** `https://api.free.ai/v1`
- **Configured model:** `auto`
- **Purpose:** Understand the request, classify the task, and improve the prompt.
- **Why `auto`:** It is Free.ai's general chat model route. The exact underlying model can be selected by the provider, so this project does not claim that one fixed model is always used.

Free.ai currently advertises **30,000 free tokens per day** for its self-hosted models, with a free-plan monthly API request cap of 1,000 requests and a rate limit of 60 requests per minute. The configured `auto` route uses Free.ai's self-hosted models and is covered by that daily pool. This allowance is for the text-model provider; it does not pay for Magic Hour image or video jobs. Provider limits and model availability can change.

References: [Free.ai API documentation](https://free.ai/api/) · [Free.ai developer pricing and limits](https://free.ai/developer/)

### 3. Image and video models — Magic Hour

Magic Hour handles the actual media generation and editing. These are the default model IDs configured in this repository:

| Task | Provider | Configured model |
| --- | --- | --- |
| Image generation | Magic Hour | `z-image-turbo` |
| Image editing | Magic Hour | `flux-2-klein` |
| Video generation | Magic Hour | `minimax-h3` |
| Video editing | Magic Hour | `ltx-2.5` |

The model IDs can be changed through environment variables. Availability, output limits, and credit costs depend on the selected model, duration, resolution, account tier, and Magic Hour's current rules.

**How credits work:** Magic Hour uses a separate credit balance from Free.ai. Magic Hour's current FAQ says its standard Basic offer includes **300 signup credits**, plus **100 credits per daily claim for up to seven total claims** (claim eligibility and lifetime limits apply). The FAQ also describes onboarding rewards that can bring the total to up to 600 credits. Check your own account's balance and claim eligibility because offers can vary. These credits are shared by the Magic Hour web app and API; they are not multiplied by creating extra API keys for the same account. Use the app's video estimate endpoint or Magic Hour's calculator to check the cost of a specific job before generating.

- [Magic Hour pricing and credit packs](https://magichour.ai/pricing) · [Magic Hour free credits FAQ](https://magichour.ai/faq)
- [Magic Hour API pricing calculator help](https://help.magichour.ai/en/articles/8350794-api-pricing-calculator-credit-packs-and-auto-reload)
- [Z-Image Turbo API details](https://magichour.ai/api/image-generator)
- [MiniMax H3 API details](https://magichour.ai/api/minimax-h3)
- [LTX-2.5 API details](https://magichour.ai/api/ltx-2-5)

## 🔁 Why the API-key fallback exists

Media generation can fail when an API key has no remaining credits, is invalid, is not permitted to use a model, or is being rate-limited. Instead of stopping immediately, the backend can try another configured Magic Hour key.

Configure up to four keys:

1. `MAGICHOUR_API_KEY`
2. `MAGICHOUR_API_KEY_2`
3. `MAGICHOUR_API_KEY_3`
4. `MAGICHOUR_API_KEY_4`

**Example:** Key 1 receives an insufficient-credit response. The backend tries Key 2. If Key 2 is also rejected for a supported reason, it tries Key 3, and then Key 4. The first successful key is used for that job.

For image/video editing, the source file is uploaded again using the next key because uploaded assets belong to the account associated with that key.

### Which errors trigger fallback?

- Insufficient-credit responses and HTTP `402`
- Authentication failures (`401`)
- Permission failures (`403`)
- Rate-limit responses (`429`)

The code deliberately does **not** automatically retry timeouts, connection loss, or server errors (`5xx`). In those cases, the provider may already have accepted and charged for the job. Blindly submitting the same request again could create duplicate paid jobs.

### A note about using multiple accounts

The fallback feature is for resilience when you have multiple valid, authorized API keys. Multiple keys belonging to the **same account do not create extra credits**; they use that account's balance. If keys belong to separate accounts, each account has its own balance, but only use accounts and keys in ways permitted by the provider's terms. This feature is not a way to bypass free-tier restrictions.

### Fallback limitations

The key used to create a job is remembered in server memory. A server restart clears that mapping. Image status lookups have a read fallback across configured keys; video status polling currently relies on the remembered job key and may fail after a restart if the job was created with a non-primary key. This is a known limitation, not a guarantee of seamless recovery.

## 🛠️ Technology stack

| Technology | Role |
| --- | --- |
| HTML, CSS, JavaScript | Browser interface |
| Node.js | JavaScript runtime for the backend |
| Express.js | HTTP server and API routes |
| Vercel AI SDK | Calls the configured text model |
| `@ai-sdk/openai` | OpenAI-compatible provider adapter |
| Free.ai | Default text-model API |
| Magic Hour API | Image/video generation and editing |
| Multer | Handles uploaded media files |
| Render | Hosts the deployed web application |

## 🚀 Run locally

### Requirements

- Node.js 18 or newer (Node.js 20+ recommended)
- A Free.ai API key (or a key from another supported text provider)
- At least one Magic Hour API key
- Available provider credits for the media jobs you want to run

### 1. Clone the repository

```bash
git clone https://github.com/rnaveenpatil/gostudio-imagination.git
cd gostudio-imagination
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Open `backend/.env` and add your API keys:

```env
PORT=3000

# Text model
AI_PROVIDER=freeai
FREE_AI_API_KEY=your_free_ai_api_key
FREE_AI_BASE_URL=https://api.free.ai/v1
FREE_AI_MODEL=auto

# Magic Hour
MAGICHOUR_API_KEY=your_magic_hour_api_key
MAGICHOUR_API_KEY_2=
MAGICHOUR_API_KEY_3=
MAGICHOUR_API_KEY_4=

# Default media models
MAGICHOUR_IMAGE_MODEL=z-image-turbo
MAGICHOUR_EDIT_MODEL=flux-2-klein
MAGICHOUR_VIDEO_MODEL=minimax-h3
MAGICHOUR_VIDEO_EDIT_MODEL=ltx-2.5
MAGICHOUR_VIDEO_RESOLUTION=480p
```

Only add extra Magic Hour keys if you have valid keys you are authorized to use. Never commit your real `.env` file or paste API keys into source code.

### 4. Start the application

```bash
npm start
```

For development with automatic restart:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The Express server serves the frontend and API from the same process, so you do not need to start a separate frontend server.

## ☁️ Deployment on Render

This project is deployed on **Render**. The Express backend serves the frontend, so deploy it as one Node web service.

| Render setting | Value |
| --- | --- |
| Repository | `rnaveenpatil/gostudio-imagination` |
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |

Add the required API keys under the Render service's **Environment** settings. Do not upload your local `.env` file to GitHub.

After deployment, Render provides the public URL:

**[https://gostudio-imagination.onrender.com/](https://gostudio-imagination.onrender.com/)**

If the service is on Render's free instance type, it may sleep when idle and take time to respond to the first request after waking.

## 📁 Project structure

```text
.
├── assets/
│   ├── Screenshot From 2026-12-31 20-59-47.png
│   ├── gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png
│   └── gostudio-image-cmybpysm201gxm801scs7vpdv.png
├── frontend/
│   └── index.html          # UI, styling, and browser-side logic
└── backend/
    ├── server.js           # Express server and API routes
    ├── orchestrator.js     # Intent routing, guardrails, prompt enhancement
    ├── magichour.js        # Magic Hour API client and key fallback
    ├── image.js            # Image generation and editing
    ├── video.js            # Video generation and editing
    ├── .env.example        # Environment variable template
    └── package.json        # Dependencies and scripts
```

## 🔌 Main API routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api` | Service and orchestrator information |
| `GET` | `/api/models` | Configured providers and model IDs |
| `POST` | `/api/chat` | Main prompt, routing, and attachment workflow |
| `POST` | `/api/image/generate` | Start image generation |
| `GET` | `/api/image/:id` | Check image job status |
| `GET` | `/api/image/:id/content` | Retrieve generated image content |
| `GET` | `/api/video/estimate` | Estimate video credit usage |
| `POST` | `/api/video/generate` | Start video generation |
| `GET` | `/api/video/:id` | Check video job status |
| `GET` | `/api/video/:id/content` | Retrieve generated video content |

## ⚙️ Environment variables

| Variable | Description |
| --- | --- |
| `PORT` | Port used by the Express server |
| `AI_PROVIDER` | Text provider: `freeai`, `inferway`, `openai`, or `openrouter` |
| `FREE_AI_API_KEY` | Free.ai API key |
| `FREE_AI_BASE_URL` | Free.ai OpenAI-compatible API base URL |
| `FREE_AI_MODEL` | Free.ai model ID; defaults to `auto` |
| `INFERWAY_API_KEY` / `INFERWAY_MODEL` | Optional Inferway provider configuration |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | Optional OpenAI-compatible provider configuration |
| `OPENROUTER_API_KEY` | Optional OpenRouter key |
| `MODEL_DEFAULT` / `MODEL_FAST` / `MODEL_SMART` | Override model IDs used for different text tasks |
| `SYSTEM_PROMPT` | Optional additional style instruction |
| `MAGICHOUR_API_KEY` through `MAGICHOUR_API_KEY_4` | Up to four Magic Hour API keys for fallback |
| `MAGICHOUR_BASE_URL` | Magic Hour API base URL |
| `MAGICHOUR_IMAGE_MODEL` | Image generation model ID |
| `MAGICHOUR_EDIT_MODEL` | Image editing model ID |
| `MAGICHOUR_VIDEO_MODEL` | Video generation model ID |
| `MAGICHOUR_VIDEO_EDIT_MODEL` | Video editing model ID |
| `MAGICHOUR_VIDEO_RESOLUTION` | Default video resolution |

## ⚠️ Current limitations

- Media jobs are asynchronous and may take time; the browser polls for their status.
- Actual generation/editing costs are charged by Magic Hour and vary by model and settings. Free.ai's text allowance does not cover these media costs.
- Uploaded files are limited to 100 MB.
- Supported image formats include PNG, JPG/JPEG, HEIC/HEIF, WebP, AVIF, TIFF, BMP, and JP2.
- Supported video formats include MP4, M4V, MOV, and WebM.
- Job-to-key mappings are stored in memory and are lost when the server restarts.
- Video polling does not yet have the same cross-key read fallback as image polling.
- The repository does not currently include an automated test suite. Test with real provider credentials before relying on it for production workloads.

---

<p align="center">
  <strong>GoStudio Imagination</strong><br>
  <a href="https://gostudio-imagination.onrender.com/">Open the live app</a> ·
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">View source on GitHub</a>
</p>
