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
      <img src="assets/Screenshot%20From%202026-12-31%2020-59-47.png" alt="GoStudio application screenshot" width="100%">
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

GoStudio separates **understanding the request** from **creating the media**:

- 🧠 **Vercel AI SDK + text LLM:** understands what the user wants, routes the task, and improves the prompt.
- 🎨 **Magic Hour API:** generates or edits the actual image or video.
- ⚙️ **Express + orchestrator:** connects the steps and manages the workflow.

This separation lets GoStudio use text models for language tasks and dedicated media models for image/video work.

### 💸 Why this approach keeps costs low

The project is designed to use **available free-tier and promotional credits first**, rather than depend on a paid media API such as fal.ai.

- **Text AI:** Free.ai is the default provider. The app also supports Inferway, OpenAI, and OpenRouter; one provider is selected for a run.
- **Media AI:** Magic Hour handles image and video generation/editing.
- **Credit-aware key rotation:** the backend can use multiple configured Magic Hour API keys. If a request is rejected because of authentication, available-credit, permission, or rate-limit conditions, it can try the next configured key.
- **Why this helps:** when the configured keys have separate available free or promotional balances, GoStudio can use those balances in sequence instead of immediately depending on a paid fal.ai integration.

The goal is to keep usage at **no additional API cost while free credits are available**. This is not unlimited free generation: free credits, promotions, and provider limits depend on each service and can run out or change. Multiple keys connected to the same account share that account's credit balance.

### Why Vercel AI SDK and Magic Hour instead of fal SDK?

They have different roles in this project:

- **Vercel AI SDK** provides a consistent interface for the text LLM workflow and supported text providers.
- **Magic Hour API** is the media service currently integrated for image/video generation and editing.
- **fal.ai** provides its own hosted media models and credit-based API. It is a separate service, not a drop-in replacement for either the current text-provider integration or Magic Hour.

Using fal.ai would add another service and its own credit balance. GoStudio instead keeps the existing Magic Hour integration and uses its available free/promotional credits through the key-rotation mechanism. The decision is about keeping the project's API usage cost as close to zero as the available free credits allow—not about claiming that one provider's models are universally better.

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

## 🧩 How GoStudio's main mechanisms work

### 🧠 1. Orchestration — deciding what should happen

The orchestrator is the workflow controller. It reads the latest message and recent conversation context, then classifies the request as image generation, video generation, editing, chat, or refusal.

It uses the fast text model (`MODEL_FAST`) for this decision. If the LLM is unavailable or its response cannot be parsed, the backend has a lightweight keyword-based fallback; if media is attached, it can use the attachment type to choose the matching media path.

### ✍️ 2. Prompt enhancement — turning an idea into a usable prompt

A short request often leaves visual details unspecified. For image/video generation, GoStudio sends the request to the configured text model (`MODEL_DEFAULT`) with instructions to expand it into a clearer visual prompt.

For editing, a separate edit-focused prompt instruction tells the model to preserve the uploaded media and change only what the user requested. If prompt enhancement fails, GoStudio continues with the original user prompt rather than stopping the task.

### 🛡️ 3. Guardrails — keeping the assistant in scope

GoStudio combines code-based prompt-injection pattern checks with system instructions for the text model. The assistant is restricted to image/video creation, editing, and brief related conversation. These checks are part of the orchestration layer; there is no separate guardrail AI model.

### 🔁 4. API key fallback — using available free credits

The media integration can hold multiple Magic Hour API keys. When a request receives a supported rejection (such as an authentication, credit, permission, or rate-limit response), GoStudio tries the next configured key.

This is intended to make use of separate accounts' available free or promotional credits and reduce the need for paid API usage. It does not create extra credits: keys belonging to the same account use the same account balance. If every configured key is exhausted or rejected, the media request cannot proceed until credits or access become available again.

The backend avoids rotating keys after ambiguous timeouts or server failures, because the provider may already have accepted the generation job. Retrying such a request could start a second job and consume credits twice.

### ⏳ 5. Background job tracking — waiting for the result

Magic Hour returns a job ID when generation or editing starts. GoStudio periodically checks that job's status and retrieves the output when it is ready. Status checks are ordinary API requests; they do not call an LLM.

### 🖥️ 6. Result handling — showing the media

When the provider marks the job complete, the backend returns the generated image or video information to the frontend, where GoStudio displays the result.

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

## 🖼️ Example creations

Here are two examples created with GoStudio.

<p align="center">
  <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example one" width="48%">
  <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example two" width="48%">
</p>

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
- Job-to-key mappings are stored in server memory and are cleared when the server restarts.
- Video status polling does not yet have the same cross-key fallback as image status polling.
- The repository does not currently include an automated test suite. Test with real provider credentials before using it for important production work.

---

<p align="center">
  <strong>GoStudio Imagination</strong><br>
  <a href="https://gostudio-imagination.onrender.com/">Open the live app</a> ·
  <a href="https://github.com/rnaveenpatil/gostudio-imagination">View source on GitHub</a>
</p>
