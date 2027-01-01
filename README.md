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

### 💸 Why we chose this setup

The project uses separate services for language understanding and media generation:

- **Text AI:** The Vercel AI SDK connects the application to the selected text provider (Free.ai by default; Inferway, OpenAI, and OpenRouter are also supported). The configured provider and model roles are controlled through environment variables.
- **Media AI:** Magic Hour API performs the actual image/video generation and editing.
- **Our orchestration layer:** Custom application logic coordinates the request, selects the task path and model roles, enhances prompts, calls the required media operation, and handles the result.

During our testing setup, an eligible Magic Hour account provided an initial allocation of 300 credits after account registration. We configured API keys from separate accounts so that, when one account's key is rejected for a supported account/API condition, the system can try another configured account's key. Credit availability and promotional offers are controlled by Magic Hour and may change; this is not a promise of permanent or unlimited free usage.

### Why we built our own orchestrator instead of using the fal Agent SDK

We did not use the fal Agent SDK as the application's orchestration layer. We built our own orchestration workflow using the Vercel AI SDK as the text-model integration layer, together with application code that controls the full request flow.

Our custom orchestration layer handles:

- 🧠 **Request understanding:** interprets the latest user request and relevant conversation context.
- 🔀 **Task routing:** chooses image generation, video generation, image editing, video editing, chat, or refusal.
- 🧩 **Model selection:** uses configured fast/default model roles for the relevant text tasks.
- ✨ **Prompt enhancement:** prepares generation prompts and edit-specific instructions.
- 🛠️ **Tool/API coordination:** calls the appropriate Magic Hour image or video operation.
- 🔄 **API-key fallback:** tries another configured Magic Hour account key after supported account/API rejections.
- ⏳ **Job tracking and result handling:** checks asynchronous media jobs and returns the result to the app.

The Vercel AI SDK provides the interface for calling the text model; the routing, workflow decisions, prompt logic, and fallback behaviour are implemented in our own application code. Magic Hour supplies the media-generation and editing APIs.

We chose this approach to control the orchestration logic ourselves and use the available Magic Hour account credits during testing, rather than build the application around fal's separate credit-based media API. This is an architectural and cost-flexibility decision, not a claim that fal is incapable of orchestration or that its models are inferior.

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

### 🔁 4. API-key fallback — keeping testing reliable

For testing, we configured Magic Hour API keys from separate accounts. During our setup, an eligible account provided an initial 300-credit allocation. If a request is rejected for a supported condition—such as an authentication, insufficient-credit, permission, or rate-limit response—the backend automatically tries the next configured account key.

| Situation | What GoStudio does |
| --- | --- |
| ✅ The current API key works | Continues with that account |
| 🔐 Authentication or permission rejection | Tries the next configured key |
| 💳 Insufficient credits | Tries the next configured key |
| 🚦 Rate-limit rejection | Tries the next configured key |
| ⚠️ Ambiguous timeout or server error | Does not automatically retry, because the provider may already have accepted the paid job |
| ❌ All configured keys are rejected | Returns an error; the request cannot continue |

The fallback is intended to make testing more reliable when one configured account cannot process a request. It is not a way to create extra credits: multiple keys from the same account share one balance. Each separate account has its own balance, subject to the provider's eligibility, terms, and current credit policy. The 300-credit allocation describes the testing setup and is not a guarantee of an ongoing free allowance.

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

**Requirements:** Node.js 18+ and API keys for one text provider plus Magic Hour.

```bash
git clone https://github.com/rnaveenpatil/gostudio-imagination.git
cd gostudio-imagination/backend
npm install
cp .env.example .env
```

Open `.env` and set:

- `AI_PROVIDER`: choose `freeai`, `inferway`, `openai`, or `openrouter`.
- The matching text-provider key: `FREE_AI_API_KEY`, `INFERWAY_API_KEY`, `OPENAI_API_KEY`, or `OPENROUTER_API_KEY`.
- `MAGICHOUR_API_KEY`: required for image and video generation/editing.

Then run:

```bash
npm start
```

Open **http://localhost:3000**. For development with automatic restarts, run `npm run dev`.

**Optional settings:** `MODEL_DEFAULT`, `MODEL_FAST`, and `MODEL_SMART` override text model roles. Provider base URLs, `SYSTEM_PROMPT`, extra Magic Hour keys, and media model IDs can also be changed in `.env`. Defaults are already provided in `.env.example`.

Keep `.env` private and never commit real API keys.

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

## 🖼️ Example creations and prompts

The app screenshot above shows a complete text-to-image example: the user's prompt, GoStudio's enhanced prompt, and the generated result. Here are two more generated image outputs.

<p align="center">
  <img src="assets/gostudio-image-cmyayq8qp01pgik01j7h1kqrs.png" alt="GoStudio generated image example one" width="48%">
  <img src="assets/gostudio-image-cmybpysm201gxm801scs7vpdv.png" alt="GoStudio generated image example two" width="48%">
</p>

### Try the other supported workflows

These are example prompts you can try in the app. For editing, attach the source file first.

| Workflow | Example prompt |
| --- | --- |
| 🎬 Text to video | "A cinematic drone shot flying over the Western Ghats at sunrise, with mist moving through the green hills." |
| 🖼️ Edit an image | "Keep the person unchanged, replace the background with a beach at sunset, and match the lighting naturally." |
| 🎞️ Edit a video | "Keep the main subject unchanged, make the colors warmer, and add a smooth cinematic look." |

**Editing note:** GoStudio edits media that you upload with the request. It does not edit a previous generated result unless you attach that result again.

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

## V1 prototype and V2 product direction

**V1 is the working prototype built in this project.** It demonstrates one text-LLM-powered orchestrator that understands a user's request, improves the prompt, chooses the relevant workflow and configured media model, and coordinates image/video generation or editing. It is a prototype, not a finished production product.

| Area | V1 — What is built, and the hard parts | V2 — What should improve |
| --- | --- | --- |
| **Orchestrator and text LLM** | A text LLM interprets the request and conversation context, then helps choose the task path. The hard part is that model responses can be unclear, invalid, or inconsistent; the backend has a basic fallback path, but that is not equivalent to reliable reasoning. | Make routing more dependable, handle ambiguous requests explicitly, and support multi-step creative tasks with clearer decisions. |
| **Prompt enhancement** | The text LLM expands generation prompts and uses edit-focused instructions for uploaded media. Short or vague requests are difficult to translate into precise visual instructions, and an edit can still change more than the user intended. | Improve prompt controls, preserve user intent more consistently, and let users review or refine the enhanced prompt before execution. |
| **Model and workflow routing** | The orchestrator selects the configured image-generation, video-generation, image-editing, or video-editing path and its configured model role. Routing depends on the available provider endpoints and configuration. | Choose providers/models using task fit, quality, speed, cost, and availability—not only fixed configuration. |
| **Image and video generation/editing** | The prototype supports text-to-image, text-to-video, uploaded-image editing, and uploaded-video editing through Magic Hour. Output quality, supported operations, processing time, and edit precision depend on the external service. Editing requires the source media to be attached to the request. | Add stronger editing controls, more precise revisions, better consistency, and additional providers or models where they offer a real advantage. |
| **API-key fallback** | The backend can try another configured Magic Hour key for supported rejection responses. A key failure is not always safe to retry: an ambiguous timeout may mean the provider already accepted the job, so blindly retrying could create duplicate paid work. | Add clearer provider health and error classification, safer job recovery, and duplicate-job protection before expanding automatic retries. |
| **Background jobs and results** | The app starts asynchronous media jobs, checks their status, and displays completed results. Long-running jobs and provider delays make the experience slower; some job-to-key tracking is held in server memory and is lost on restart. | Use durable job storage and queues, show progress clearly, recover jobs after restarts, and improve notifications and result management. |
| **Guardrails and testing** | Code checks and LLM instructions keep the assistant focused on supported creative tasks. These checks are not a guarantee against every bad or unexpected request, and the repository does not yet have an automated test suite. | Expand automated tests, strengthen input validation and content-safety handling, and monitor failures in real usage. |
| **User experience and product features** | V1 provides a chat-style interface for submitting requests and viewing media results. It is focused on proving the core workflow rather than providing a complete creative workspace. | Add user accounts, saved projects and history, reusable workflows, usage tracking, credits, and billing only when the core experience is reliable. |

### The main difficulties exposed by V1

The difficult part was not simply connecting an image API and a video API. It was making the whole chain work together: interpreting natural-language requests, improving prompts without changing the user's intent, selecting the right workflow, dealing with provider-specific failures and credit limits, waiting for asynchronous jobs, and returning the correct result. External API behaviour and processing times are outside the app's control. The current fallback is deliberately limited because retrying an ambiguous failure can start and charge for the same job twice.

### What V2 should prioritize

Do not add features just to make the roadmap look bigger. The sensible order is:

1. **Reliability first:** improve routing, error handling, job persistence, safe retries, and automated tests.
2. **Editing quality:** make image and video edits more predictable and preserve the parts users did not ask to change.
3. **A usable workspace:** add saved projects, generation history, and the ability to continue working with previous results.
4. **Product foundations:** add usage limits, credit accounting, and billing with transparent costs.
5. **Scale and operations:** improve monitoring, performance, security, and infrastructure for more users.

V2 is a proposed product direction, not a claim that these capabilities already exist.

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
