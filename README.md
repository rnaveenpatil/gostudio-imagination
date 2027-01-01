# GoStudio Imagination

<p align="center">
  <strong>Create and edit images and videos using natural-language prompts.</strong>
</p>

<p align="center">
  <a href="https://gostudio-imagination.onrender.com/">
    <img src="https://img.shields.io/badge/🚀_LAUNCH_APP-OPEN_GOSTUDIO-FF6B35?style=for-the-badge&logo=rocket&logoColor=white" alt="Launch GoStudio">
  </a>
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">
    <img src="https://img.shields.io/badge/VIEW_SOURCE-GITHUB-24292F?style=for-the-badge&logo=github" alt="View source on GitHub">
  </a>
</p>

<p align="center">
  <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio application screenshot" width="90%">
</p>

## What is GoStudio?

GoStudio is an AI-powered creative app. Describe what you want, and its orchestrator interprets the request, improves the prompt, selects the relevant workflow, and calls the media API.

- Generate images and videos from text.
- Edit uploaded images and videos.
- Chat with the assistant about supported creative tasks.
- View generated results in the conversation.

## How the AI architecture works

GoStudio separates language reasoning from media generation:

- **Vercel AI SDK + text LLM:** understands requests, selects the workflow, and enhances prompts.
- **Custom orchestrator:** coordinates routing, model roles, API calls, guardrails, fallback, and job handling.
- **Magic Hour API:** performs the actual image/video generation and editing.
- **Express backend:** connects the frontend to the orchestration and media services.

The Vercel AI SDK is the text-model integration layer. The routing and workflow logic are implemented in our application; Magic Hour handles the media operations.

### Why this setup?

We built a custom orchestrator rather than using the fal Agent SDK as the application's orchestration layer. This gives us direct control over request handling and lets us use Magic Hour for media generation/editing during the prototype.

During testing, eligible Magic Hour accounts provided an initial 300-credit allocation. The prototype can use configured keys from separate accounts and try another key after supported account/API rejections. Credits and promotional offers are controlled by Magic Hour and can change. This is not unlimited or guaranteed free usage, and multiple keys from one account share the same balance.

## Request flow

```mermaid
flowchart TD
    A["User prompt or uploaded media"] --> B["Express backend"]
    B --> C["Custom orchestrator"]
    C --> D["Guardrails + text LLM"]
    D --> E{"Task"}
    E -->|Image / video generation or editing| F["Prompt enhancement"]
    E -->|Chat| G["Short response"]
    F --> H["Magic Hour media API"]
    H --> I["Track background job"]
    I --> J["Display result"]
    G --> J
```

## Main mechanisms

- **Request understanding and routing:** the fast text model (`MODEL_FAST`) interprets the request and selects image generation, video generation, image editing, video editing, chat, or refusal. A lightweight fallback is available if the model response cannot be used.
- **Prompt enhancement:** the default text model (`MODEL_DEFAULT`) expands generation prompts. Edit-specific instructions aim to preserve the uploaded media and change only what the user requested. If enhancement fails, the original prompt is used.
- **Guardrails:** code-based prompt checks and LLM instructions keep the assistant focused on supported creative tasks. These are practical safeguards, not a guarantee against every unsafe or unexpected input.
- **API-key fallback:** another configured Magic Hour key is tried for supported authentication, permission, insufficient-credit, or rate-limit rejections. Ambiguous timeouts and server errors are not blindly retried because the provider may already have accepted the job, risking duplicate charges.
- **Background jobs:** Magic Hour returns a job ID. The backend checks its status and returns the output when processing finishes; status checks do not require another LLM call.

## Default media models

| Task | Provider model |
| --- | --- |
| Image generation | `z-image-turbo` |
| Image editing | `flux-2-klein` |
| Video generation | `minimax-h3` |
| Video editing | `ltx-2.5` |

These are the configured defaults and can be changed in `backend/.env`. Availability, output quality, processing time, and cost depend on the provider.

## Technology stack

- HTML, CSS, JavaScript
- Node.js and Express
- Vercel AI SDK
- Text providers: Free.ai (default), Inferway, OpenAI, and OpenRouter
- Magic Hour API for image/video generation and editing
- Multer for uploaded files
- Render for deployment

## Run locally

**Requirements:** Node.js 18+, one supported text-provider API key, and a Magic Hour API key.

```bash
git clone https://github.com/rnaveenpatil/gostudio-imagination.git
cd gostudio-imagination/backend
npm install
cp .env.example .env
npm start
```

Before starting, add your keys to `.env`:

- Set `AI_PROVIDER` to `freeai`, `inferway`, `openai`, or `openrouter`.
- Add the matching key: `FREE_AI_API_KEY`, `INFERWAY_API_KEY`, `OPENAI_API_KEY`, or `OPENROUTER_API_KEY`.
- Set `MAGICHOUR_API_KEY`.

Open **http://localhost:3000**. Use `npm run dev` for development with automatic restarts.

Optional settings such as `MODEL_DEFAULT`, `MODEL_FAST`, `MODEL_SMART`, provider URLs, and media model IDs are documented in `.env.example`. Keep real API keys private; never commit `.env`.

## Deploy on Render

Deploy the backend as one web service:

| Setting | Value |
| --- | --- |
| Root directory | `backend` |
| Build command | `npm install` |
| Start command | `npm start` |

Add the required API keys in Render's Environment settings.

**Live app:** https://gostudio-imagination.onrender.com/

## Example creations

The screenshot above shows a text-to-image request, its enhanced prompt, and the generated result.

<p align="center">
  <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example one" width="48%">
  <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example two" width="48%">
</p>

### Try these workflows

For editing, attach the source image or video first.

- **Text to video:** "A cinematic drone shot flying over the Western Ghats at sunrise, with mist moving through the green hills."
- **Edit an image:** "Keep the person unchanged, replace the background with a beach at sunset, and match the lighting naturally."
- **Edit a video:** "Keep the main subject unchanged, make the colors warmer, and add a smooth cinematic look."

GoStudio edits media attached to the request. To edit a previous generated result, attach that result again.

## V1 prototype → V2 direction

**V1 is the working prototype.** It demonstrates the core flow: understand a request, enhance its prompt, select a workflow, call the media API, and display the result. The main challenges are inconsistent LLM decisions, preserving intent during prompt enhancement, external API failures and credit limits, and handling long-running jobs safely.

### V1 — What is implemented

- **Orchestration:** a text LLM interprets requests and routes image/video generation, editing, chat, or refusal.
- **Prompt enhancement:** generation prompts are expanded; editing uses instructions intended to preserve the uploaded source.
- **Media workflows:** text-to-image, text-to-video, image editing, and video editing through Magic Hour.
- **Fallback:** supported API rejections can trigger another configured account key; ambiguous failures are not retried automatically to avoid duplicate jobs.
- **Jobs and results:** asynchronous jobs are checked until completion and results are shown in the chat.
- **Guardrails and interface:** basic code/LLM safeguards and a chat-style UI support the prototype workflow.

### V2 — What should improve

- **More reliable orchestration:** handle ambiguity, invalid model responses, and multi-step creative requests more consistently.
- **Better editing control:** preserve unchanged parts of source media and make revisions more precise.
- **Safer infrastructure:** persist jobs, recover after server restarts, improve provider health checks, and prevent duplicate submissions.
- **Stronger quality assurance:** add automated tests, better validation, and failure monitoring.
- **A complete workspace:** add saved projects, generation history, reusable workflows, usage tracking, and transparent credit/billing controls.
- **Production readiness:** improve security, performance, observability, and operational reliability.

V2 items are proposed improvements, not features currently available in V1.

## Project structure

```text
.
├── assets/                 # Screenshots and generated examples
├── frontend/
│   └── index.html          # User interface
└── backend/
    ├── server.js           # Express server and API routes
    ├── orchestrator.js     # Routing, prompts, and guardrails
    ├── magichour.js         # Media API client and key fallback
    ├── image.js             # Image workflows
    ├── video.js             # Video workflows
    ├── .env.example         # Environment template
    └── package.json         # Dependencies
```

---

<p align="center">
  <strong>GoStudio Imagination</strong><br>
  <a href="https://gostudio-imagination.onrender.com/">Open the live app</a> ·
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">View source on GitHub</a>
</p>
