# GoStudio Imagination

<p align="center">
  <strong>Create and edit images and videos using simple text instructions.</strong>
</p>

<div align="center">
  <a href="https://gostudio-imagination.onrender.com/">
    <img src="https://img.shields.io/badge/🚀_OPEN_LIVE_APP-Try_GoStudio-16A34A?style=for-the-badge" alt="Open the live GoStudio app">
  </a>
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">
    <img src="https://img.shields.io/badge/⭐_VIEW_SOURCE-GitHub-24292F?style=for-the-badge&logo=github" alt="View source code">
  </a>
</div>

<p align="center">
  <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio Imagination application preview" width="88%">
</p>

<p align="center">
  <em>Live app hosted on Render</em>
</p>

---

## What is GoStudio?

GoStudio is an AI-powered image and video creation app. Write what you want in normal English. The app understands your request, improves the prompt when needed, and sends it to the right media service.

You can:
- Generate images from text.
- Generate videos from text.
- Upload an image and ask for edits.
- Upload a video and ask for edits.
- Continue a task through a simple chat interface.

## Why this AI architecture?

GoStudio uses different tools for different jobs. One tool does not need to do everything.

| Tool | What it does |
| --- | --- |
| **Vercel AI SDK** | Connects the app to text LLM providers and helps run text-model requests. |
| **Free.ai / Inferway / OpenAI / OpenRouter** | Understands user requests, chooses the task, improves prompts, and generates chat replies. |
| **Magic Hour API** | Generates and edits the actual images and videos. |
| **Express.js** | Connects the frontend to the AI services through backend API routes. |

### Why do we use the Vercel AI SDK?

The Vercel AI SDK gives the backend one common way to call different text-model providers. This makes it easier to switch between supported LLM providers without rewriting the app's prompt and orchestration logic.

For example, the same prompt-enhancement function can use Free.ai, OpenAI, or OpenRouter by changing the provider configuration.

### Why not replace it with the fal SDK?

They solve different problems:

- **Vercel AI SDK** is used here for text-model requests and the app's LLM workflow.
- **fal SDK** is mainly used to call models hosted on fal.ai, including image and video models. It does not directly replace the existing Magic Hour API or the current text-provider setup.
- **Magic Hour and fal.ai are separate services.** Their API keys, endpoints, model IDs, and request formats are different. A Magic Hour API key cannot be used with fal SDK.

There is also a cost reason. fal.ai generation uses fal credits and is not a guaranteed free replacement for the current Magic Hour setup. Moving to fal would require a separate fal account/key and paid credits after any promotional credits. We therefore keep the current Magic Hour integration instead of switching services and adding another usage cost.

**In short:** Vercel AI SDK handles the text LLM connection. Magic Hour handles media generation and editing. We keep them because they fit the current app and provider setup.

## How the app works

```text
You enter a prompt or upload media
                |
                v
          Express backend
                |
                v
           Orchestrator
                |
       Understand the request
                |
       +--------+---------+
       |                  |
       v                  v
  Text LLM             Guardrails
       |
       v
  Improve prompt if needed
       |
       v
  Magic Hour image/video API
       |
       v
  Wait for job to finish
       |
       v
  Show the result in GoStudio
```

## Main mechanisms — simply explained

### 1. Orchestrator

The orchestrator is the app's decision-maker. It reads the user's message and decides whether the request is for image generation, video generation, image editing, video editing, or a normal in-scope reply. It then sends the task to the correct backend function.

### 2. Prompt enhancement

Users may write short prompts such as "make this cinematic". That may not give an image or video model enough detail.

The text LLM rewrites the request into a clearer prompt with useful details while keeping the user's original idea. The improved prompt is then sent to Magic Hour.

Prompt enhancement improves the instructions; it does not guarantee a perfect result.

### 3. Fallback system

An API request can fail because a key is invalid, has no credits, lacks permission, or has reached a rate limit.

GoStudio can try another configured Magic Hour API key for supported errors instead of stopping immediately.

Configure keys using:
- `MAGICHOUR_API_KEY`
- `MAGICHOUR_API_KEY_2`
- `MAGICHOUR_API_KEY_3`
- `MAGICHOUR_API_KEY_4`

**Important:** Multiple keys from the same Magic Hour account do not create extra credits. Use only keys and accounts you are authorized to use. The app does not blindly retry every error: retrying after a timeout or server error could create a duplicate paid job.

### 4. Job status and result handling

Image and video generation can take time. Magic Hour returns a job identifier. GoStudio checks the job status and shows the result when it is ready.

### 5. Safety checks

The backend checks requests against its scope and prompt-injection rules before sending work to the media service. These checks help prevent unrelated or unsafe instructions from controlling the app.

## Models currently configured

These are the default model IDs in the backend environment configuration. Actual availability and cost depend on Magic Hour's current service and your account.

| Task | Provider | Default model |
| --- | --- | --- |
| Image generation | Magic Hour | `z-image-turbo` |
| Image editing | Magic Hour | `flux-2-klein` |
| Video generation | Magic Hour | `minimax-h3` |
| Video editing | Magic Hour | `ltx-2.5` |

## API credits and costs

GoStudio uses separate services for text and media:

- **Text requests:** The configured LLM provider (Free.ai by default) applies its own token limits, rate limits, and pricing.
- **Image/video requests:** Magic Hour uses its own credits. Text-provider free limits do not pay for media generation.
- **Fallback keys:** Switching keys does not add credits to the same account.

Check the provider dashboards before generating. Free offers, credits, model availability, and prices can change.

Useful links:
- [Free.ai API](https://free.ai/api/)
- [Free.ai developer plans](https://free.ai/developer/)
- [Magic Hour pricing](https://magichour.ai/pricing)
- [Magic Hour FAQ](https://magichour.ai/faq)
- [Magic Hour API pricing help](https://help.magichour.ai/en/articles/8350794-api-pricing-calculator-credit-packs-and-auto-reload)

## Technology stack

- HTML, CSS, and JavaScript — frontend
- Node.js — backend runtime
- Express.js — backend server and API routes
- Vercel AI SDK — text LLM integration
- Free.ai, Inferway, OpenAI, and OpenRouter — supported text providers
- Magic Hour API — image and video generation/editing
- Multer — uploaded file handling
- Render — deployment

## Run locally

### Requirements

- Node.js 18 or newer (Node.js 20+ recommended)
- An API key for one supported text provider
- At least one Magic Hour API key with available credits

### 1. Clone the repository

```bash
git clone https://github.com/rnaveenpatil/gostudio-imagination.git
cd gostudio-imagination
```

### 2. Install backend packages

```bash
cd backend
npm install
```

### 3. Add API keys

```bash
cp .env.example .env
```

Add your keys to `backend/.env`. Example:

```env
PORT=3000

# Text LLM provider
AI_PROVIDER=freeai
FREE_AI_API_KEY=your_free_ai_key
FREE_AI_BASE_URL=https://api.free.ai/v1
FREE_AI_MODEL=auto

# Magic Hour media provider
MAGICHOUR_API_KEY=your_magic_hour_key
MAGICHOUR_API_KEY_2=
MAGICHOUR_API_KEY_3=
MAGICHOUR_API_KEY_4=
```

You can configure other supported text providers and model IDs using the variables in `.env.example`. Never commit your real `.env` file or expose API keys in frontend code.

### 4. Start GoStudio

```bash
npm start
```

For development:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Render

The backend serves both the frontend and API, so deploy it as one web service.

| Setting | Value |
| --- | --- |
| Repository | `rnaveenpatil/gostudio-imagination` |
| Root directory | `backend` |
| Build command | `npm install` |
| Start command | `npm start` |

Add your text-provider and Magic Hour keys in the Render service's **Environment** settings.

**Live app:** [https://gostudio-imagination.onrender.com/](https://gostudio-imagination.onrender.com/)

## Main API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api` | App and service information |
| `GET` | `/api/models` | Configured providers and models |
| `POST` | `/api/chat` | Chat, request routing, and prompt workflow |
| `POST` | `/api/image/generate` | Start image generation |
| `GET` | `/api/image/:id` | Check image job status |
| `GET` | `/api/image/:id/content` | Get generated image |
| `GET` | `/api/video/estimate` | Estimate video credits |
| `POST` | `/api/video/generate` | Start video generation |
| `GET` | `/api/video/:id` | Check video job status |
| `GET` | `/api/video/:id/content` | Get generated video |

## Project structure

```text
.
├── assets/                 # App screenshot and generated examples
├── frontend/
│   └── index.html          # User interface
└── backend/
    ├── server.js           # Express server and API routes
    ├── orchestrator.js     # Request routing, prompts, and guardrails
    ├── magichour.js        # Magic Hour API client and key fallback
    ├── image.js            # Image generation and editing
    ├── video.js            # Video generation and editing
    ├── .env.example        # Environment variable template
    └── package.json        # Backend dependencies
```

## Current limitations

- Generation and editing take time; the app checks job status while the provider processes the request.
- Provider credits, limits, and model availability can change.
- Multiple Magic Hour keys do not multiply the credits of one account.
- Job-to-key mappings are stored in server memory and are cleared when the server restarts.
- Video status polling does not yet have the same cross-key fallback as image status polling.
- The repository does not currently include an automated test suite. Test with real provider credentials before using it for important production work.

---

<p align="center">
  <strong>GoStudio Imagination</strong><br>
  <a href="https://gostudio-imagination.onrender.com/">Open the live app</a> ·
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">View source on GitHub</a>
</p>
