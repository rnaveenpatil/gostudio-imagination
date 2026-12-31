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
    <td width="62%" align="center" valign="middle">
      <p><strong>Turn your ideas into images and videos.</strong></p>
      <p>Describe what you want, upload media, and let GoStudio handle the workflow.</p>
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

This flowchart shows how a request moves through GoStudio, from your prompt to the finished media.

```mermaid
flowchart TD
    A["✍️ User enters prompt or uploads media"] --> B["🌐 Express backend"]
    B --> C["🧠 Orchestrator"]
    C --> D["🛡️ Guardrails<br/>Code checks + LLM rules"]
    D --> E["🤖 Text LLM: MODEL_FAST<br/>Understands the request"]
    E --> F{"What does the user need?"}
    F -->|Image or image edit| G["✨ Text LLM: MODEL_DEFAULT<br/>Improves the prompt"]
    F -->|Video or video edit| G
    F -->|Chat| H["💬 Text LLM: MODEL_DEFAULT<br/>Creates a short reply"]
    G --> I{"Media task"}
    I -->|Generate image| J["🖼️ Magic Hour<br/>z-image-turbo"]
    I -->|Edit image| K["🖼️ Magic Hour<br/>flux-2-klein"]
    I -->|Generate video| L["🎬 Magic Hour<br/>minimax-h3"]
    I -->|Edit video| M["🎬 Magic Hour<br/>ltx-2.5"]
    J --> N["⏳ Check job status"]
    K --> N
    L --> N
    M --> N
    N --> O["✅ Show result in GoStudio"]
    H --> O
```

### Models at a glance

| Stage | Model |
| --- | --- |
| 🧠 Understand request | Text LLM — `MODEL_FAST` |
| ✍️ Improve prompt | Text LLM — `MODEL_DEFAULT` |
| 🖼️ Generate / edit image | Magic Hour — `z-image-turbo` / `flux-2-klein` |
| 🎬 Generate / edit video | Magic Hour — `minimax-h3` / `ltx-2.5` |

*These are the default model IDs. You can change them in `backend/.env`. Guardrails use code checks and LLM instructions; checking job status and displaying results do not require another AI model.*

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

## 🖼️ Project images

All **3 images** from the `assets/` folder are displayed below. Each image appears only once in this README.

<table>
  <tr>
    <td width="33.33%" align="center" valign="top">
      <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio application screenshot" width="100%">
      <p><strong>GoStudio app</strong></p>
    </td>
    <td width="33.33%" align="center" valign="top">
      <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example one" width="100%">
      <p><strong>Generated image 1</strong></p>
    </td>
    <td width="33.33%" align="center" valign="top">
      <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example two" width="100%">
      <p><strong>Generated image 2</strong></p>
    </td>
  </tr>
</table>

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
