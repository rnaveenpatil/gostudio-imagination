# GoStudio Imagination

<p align="center">
  <strong>Create and edit images and videos using simple text instructions.</strong>
</p>

<table>
  <tr>
    <td width="38%" align="center" valign="middle">
      <h2>✨ Try GoStudio</h2>
      <p>Create images and videos from your ideas.</p>
      <a href="https://gostudio-imagination.onrender.com/">
        <img src="https://img.shields.io/badge/🚀_LAUNCH_APP-OPEN_GOSTUDIO-FF6B35?style=for-the-badge&logo=rocket&logoColor=white" alt="Launch GoStudio">
      </a>
      <br><br>
      <a href="https://github.com/rnaveenpatil/gostudio-imagination">
        <img src="https://img.shields.io/badge/VIEW_SOURCE- GITHUB-24292F?style=for-the-badge&logo=github" alt="View source on GitHub">
      </a>
    </td>
    <td width="62%" align="center">
      <a href="https://gostudio-imagination.onrender.com/">
        <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio application preview" width="100%">
      </a>
    </td>
  </tr>
</table>

<p align="center"><em>Live application hosted on Render</em></p>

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

**The main reason is cost and free-credit availability.** fal.ai does not provide a guaranteed, permanent free API allowance. Its model APIs use prepaid credits, and each successful image or video generation consumes credits based on the model and output. fal may offer promotional credits to some accounts, but you cannot depend on those for ongoing free use.

GoStudio already uses Magic Hour and its available account credits. Switching media generation to fal would mean:
- Creating a separate fal account and API key.
- Paying for fal credits when any promotional balance is unavailable or runs out.
- Reworking the media API integration because Magic Hour and fal use different endpoints and request formats.

So we keep the current setup to avoid adding another paid service and to continue using the existing Magic Hour connection. This is a practical cost decision, not a claim that fal models are technically worse.

**In short:** Vercel AI SDK connects the text LLM providers. Magic Hour creates and edits media. We keep Magic Hour because it is already integrated and fits the project's current credit budget.

## How the app works

```text
You enter a prompt or upload media
                |
                v
          Express backend
       (Node.js — no AI model)
                |
                v
           Orchestrator
                |
                v
    Understand / classify request
    Text LLM: MODEL_FAST
    Purpose: choose image, video,
    chat, or refusal
                |
       +--------+---------+
       |                  |
       v                  v
  Guardrails          Prompt enhancement
  Code checks +       Text LLM: MODEL_DEFAULT
  LLM system rules    Purpose: rewrite the
  (not a separate     user's prompt clearly
  AI model)                |
       |                  |
       +--------+---------+
                |
                v
       Magic Hour media API
       Image generation: MAGICHOUR_IMAGE_MODEL
       Image editing: MAGICHOUR_EDIT_MODEL
       Video generation: MAGICHOUR_VIDEO_MODEL
       Video editing: MAGICHOUR_VIDEO_EDIT_MODEL
                |
                v
       Check job status with Magic Hour
       (API polling — no AI model)
                |
                v
       Display the finished result
       in GoStudio (no AI model)
```

### AI model used at each stage

| Stage | Model / service | Purpose |
| --- | --- | --- |
| Request classification | Selected text provider + `MODEL_FAST` | Reads the latest request and classifies it as image, video, chat, or refusal. |
| Guardrails | Code-based injection checks + LLM system prompt | Blocks prompt-injection patterns and keeps the assistant within image/video scope. This is not a separate guardrail model. |
| Prompt enhancement | Selected text provider + `MODEL_DEFAULT` | Converts the user's request or edit instruction into a clearer media prompt. |
| Image generation | Magic Hour + `MAGICHOUR_IMAGE_MODEL` (default: `z-image-turbo`) | Generates a new image from the enhanced prompt. |
| Image editing | Magic Hour + `MAGICHOUR_EDIT_MODEL` (default: `flux-2-klein`) | Edits the uploaded image using the enhanced edit instruction. |
| Video generation | Magic Hour + `MAGICHOUR_VIDEO_MODEL` (default: `minimax-h3`) | Generates a video from the enhanced prompt. |
| Video editing | Magic Hour + `MAGICHOUR_VIDEO_EDIT_MODEL` (default: `ltx-2.5`) | Edits the uploaded video using the enhanced edit instruction. |
| Job tracking | Magic Hour job-status API | Checks whether generation/editing is queued, processing, complete, or failed. No LLM is called for polling. |
| Result display | GoStudio frontend | Displays the generated media. No AI model is called at this stage. |

**Which text LLM is selected?** `AI_PROVIDER` selects Free.ai (default), Inferway, OpenAI, or OpenRouter. The actual model ID comes from `MODEL_FAST` for request classification and `MODEL_DEFAULT` for prompt enhancement/chat, falling back to the selected provider's configured default. For example, OpenAI defaults to `gpt-4o-mini`; Free.ai defaults to `auto`. If the text LLM is unavailable, request classification can fall back to attachment handling or simple keyword-based routing, and prompt enhancement falls back to the original prompt.

The model IDs above are defaults, not guarantees that a particular model is available on your account. You can override them in `backend/.env`.

## 🧩 Main mechanisms — simply explained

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

## 🎨 Models currently configured

These are the default model IDs in the backend environment configuration. Actual availability and cost depend on Magic Hour's current service and your account.

| Task | Provider | Default model |
| --- | --- | --- |
| Image generation | Magic Hour | `z-image-turbo` |
| Image editing | Magic Hour | `flux-2-klein` |
| Video generation | Magic Hour | `minimax-h3` |
| Video editing | Magic Hour | `ltx-2.5` |

## 💳 API credits and costs

GoStudio uses separate services for text and media:

- **Text requests:** The configured LLM provider (Free.ai by default) applies its own token limits, rate limits, and pricing.
- **Image/video requests:** Magic Hour uses its own credits. Text-provider free limits do not pay for media generation.
- **Fallback keys:** Switching keys does not add credits to the same account.

Check the provider dashboards before generating. Free offers, credits, model availability, and prices can change.

Useful links:
- [fal.ai model API pricing](https://fal.ai/docs/documentation/model-apis/pricing) — prepaid, usage-based billing.
- [fal.ai pricing](https://fal.ai/pricing)
- [Free.ai API](https://free.ai/api/)
- [Free.ai developer plans](https://free.ai/developer/)
- [Magic Hour pricing](https://magichour.ai/pricing)
- [Magic Hour FAQ](https://magichour.ai/faq)
- [Magic Hour API pricing help](https://help.magichour.ai/en/articles/8350794-api-pricing-calculator-credit-packs-and-auto-reload)

## 🛠️ Technology stack

- HTML, CSS, and JavaScript — frontend
- Node.js — backend runtime
- Express.js — backend server and API routes
- Vercel AI SDK — text LLM integration
- Free.ai, Inferway, OpenAI, and OpenRouter — supported text providers
- Magic Hour API — image and video generation/editing
- Multer — uploaded file handling
- Render — deployment

## 🚀 Run locally

You need **Node.js 18+**, one supported text-provider API key, and a Magic Hour API key.

```bash
git clone https://github.com/rnaveenpatil/gostudio-imagination.git
cd gostudio-imagination/backend
npm install
cp .env.example .env
```

Add your text-provider key and `MAGICHOUR_API_KEY` to the new `.env` file, then start the app:

```bash
npm start
```

Open **http://localhost:3000**. Use `npm run dev` if you want automatic restarts while developing.

Keep your real API keys private. Never commit the `.env` file.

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

## 🖼️ All images in the assets folder

The gallery below includes **every image currently stored in `assets/`**: the application screenshot and both generated examples.

### Application screenshot

<p align="center">
  <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio application screenshot" width="100%">
</p>

### Generated examples

<p align="center">
  <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example one" width="48%">
  <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example two" width="48%">
</p>

**Assets included:** 3 images total — 1 application screenshot and 2 generated examples.

## 📁 Project structure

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
