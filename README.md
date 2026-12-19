# MediScan AI — Clinical Report Intelligence

![MediScan AI — Editorial Hero and Interactive 3D DNA Double-Helix](docs/images/01-hero-dna.png)

AI-powered medical report parsing, biomarker extraction, and plain-language clinical decision support built with **Next.js 16**, **Node.js / Express**, **Prisma**, and **Google Gemini 2.5 Flash**.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.19-000000?style=for-the-badge&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5.14-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-2.5_Flash-4285F4?style=for-the-badge&logo=google&logoColor=white)
![MIT License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

---

## Overview

**MediScan AI** bridges the gap between dense diagnostic reports and clear patient understanding. Upload a lab PDF, scanned report image (PNG/JPG), or raw report text: a 7-agent Node.js pipeline validates clinical content, scrubs personal identifiers locally before inference, extracts biomarkers against laboratory reference intervals, scores risk stratification, and generates plain-language guidance alongside doctor consultation questions and Indian Rupee (INR) follow-up cost estimates.

---

## Interface Showcase

### 1. Clinical Intake Workbench & Live 7-Agent Execution Trace
Supports drag-and-drop file uploads (`.pdf`, `.png`, `.jpg`, `.txt`), direct report text pasting, and one-click repository test cases alongside a real-time 7-agent execution waterfall (`AgentTraceWaterfall.tsx`).

![Clinical Intake Workbench and 7-Agent Trace](docs/images/02-workbench-trace.png)

### 2. Biomarker Range Visualizer & Risk-Reactive Anatomical Heart
Visualizes every extracted biomarker against its laboratory reference interval (`BiomarkerRangeBar.tsx`), paired with a sticky right-margin low-poly wireframe heart & P-QRS-T ECG trace (`AnatomicalHeartTelemetry.tsx`) whose BPM and stroke tint react to the report's risk score (`64` / `84` / `112` BPM).

![Generated Health Insights and Biomarker Range Visualizer](docs/images/03-results-biomarkers.png)

### 3. Clinical Insights, Consultation Questions & Follow-Up Cost Breakdown
Provides plain-language clinical explanations, detection reasoning, specialist guidance, copyable questions to ask your doctor, itemized INR follow-up cost estimates, and a tabbed `Clinical Brief` / `Extracted JSON` / `Privacy Audit Log` export inspector.

![Clinical Insights and Follow-Up Cost Breakdown](docs/images/04-insights-export.png)

### 4. Clinical Safeguards & Input Guardrails
Highlights zero-retention PII scrubbing, lab-specific reference fidelity, non-medical document rejection (`422 INVALID_MEDICAL_CONTENT`), and full multi-agent audit logging.

![Clinical Safeguards Grid](docs/images/05-safeguards-footer.png)

---

## Key Capabilities

- **Multi-Format Ingestion:** Supports PDF (`pdf-parse`), scanned images (`Tesseract.js` + `Sharp` preprocessing), and plain text reports up to 40 MB.
- **Pre-Inference PII Scrubbing:** `DataPrivacyAgent` redacts patient names, DOBs, phone numbers, Aadhaar/PAN IDs, emails, MRNs, and street addresses before sending text to Gemini.
- **Non-Medical Guardrails:** `ReportProcessingAgent` rejects non-clinical uploads (invoices, receipts, inventories) with a structured `422 INVALID_MEDICAL_CONTENT` response.
- **Live 7-Agent Traceability:** Every stage records millisecond latency (`agent_traces`), redaction metrics (`scrub_report`), and database audit logs (`AuditLog`).
- **Editorial Bio-Visualization Layer:** High-FPS batched HTML5 Canvas graphics (`DnaHelixBackground.tsx` & `AnatomicalHeartTelemetry.tsx`) with `IntersectionObserver` pausing and `prefers-reduced-motion` support.
- **Structured Export:** Copyable consultation questions, `.md` clinical summary download, print-ready view, and inspectable JSON/privacy logs.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 |
| **Visualizations** | Custom HTML5 `<canvas>` 3D Projection Engines (`DnaHelixBackground`, `AnatomicalHeartTelemetry`) |
| **Backend** | Node.js + Express.js (ES Modules) |
| **AI Model** | Google Gemini 2.5 Flash via `@google/generative-ai` |
| **OCR & Parsing** | Tesseract.js + Sharp + `pdf-parse` |
| **Database** | SQLite + Prisma ORM (`@prisma/client`) |
| **Security & Auth** | Helmet, CORS, `express-rate-limit`, JWT, AES-256-CBC encryption |

---

## System Architecture

**Live Deployment:** https://mediscan-ai-fcfn.vercel.app/  
**Repository:** https://github.com/mohanshankarbotcha/MEDISCAN-AI.git  
**Event:** HackWithAditya 2026 (Team MediScan AI — Aditya Degree College, Rajahmundry)

MediScan AI is a **decoupled full-stack multi-service platform** deployed under a single Vercel domain with same-origin `/api/*` routing (`vercel.json`). Every uploaded medical report passes through a **zero-retention PII scrubbing stage** and a **fail-fast non-medical gatekeeper** before reaching Google Gemini 2.5 Flash, is stored with full audit traceability via Prisma + SQLite, and can be read aloud across **10 Indian & English languages** using a **low-latency dual-route streaming voice engine**.

### 1. High-Level End-to-End Architecture

```mermaid
flowchart LR
    U["Patient / Evaluator Browser"] --> FE

    subgraph FE["Frontend — Next.js 16 (React 19 + TS)"]
        UI["Editorial UI & Bio-Visuals<br/>(DNA Helix, Heart ECG, Range Bars)"]
        WB["Upload Workbench<br/>(PDF / PNG / JPG / WEBP / TXT / Presets)"]
        LANG["10-Language Switcher<br/>(en, te, hi, ta, kn, ml, bn, mr, gu, pa)"]
        CHAT_UI["SSE Copilot Drawer<br/>(ReportGeminiChat)"]
        VOICE_HOOK["useGeminiVoice Hook<br/>(Chunk Prefetch + v3 LRU Cache + Native te-IN)"]
    end

    FE -- "Same-Origin HTTPS (/api/*)<br/>Next.js dev proxy / Vercel rewrite" --> BE

    subgraph BE["Backend — Node.js / Express (ESM Serverless)"]
        MW["Security & Guard Middleware<br/>(Helmet, CORS, Rate Limiter, Multer 40MB)"]
        ANALYZE["POST /api/analyze<br/>7-Agent Orchestrator"]
        TRANS["POST /api/analyze/translate<br/>Fast Cached Re-Localization"]
        CHAT_API["POST /api/chat<br/>Grounded SSE Streaming"]
        VOICE_API["POST /api/voice/speak<br/>Flash v2.5 Byte Stream"]
        AUTH_FB["/api/auth · /api/feedback · /api/validation"]
    end

    BE --> ORCH["OrchestratorAgent<br/>(Latency Trace + Fail-Fast Control)"]
    ORCH --> GEM["Google Gemini 2.5 Flash<br/>(Vision Gatekeeper, Structured JSON,<br/>10-Lang Reasoning, SSE Chat)"]
    VOICE_API --> EL["ElevenLabs Streaming API<br/>(eleven_flash_v2_5 · mp3_22050_32)"]
    BE --> DB[("SQLite + Prisma ORM<br/>(User, Report, AnalysisResult,<br/>Session, AuditLog)")]
    VOICE_HOOK -- "Native te-IN voice<br/>(when available)" --> TTS_LOCAL["Browser SpeechSynthesis<br/>(0 ms lag · 0 credits)"]
```

### 2. Core Request & Safety Flows

| Flow | Trigger | Execution Path | Output / Guarantee |
|---|---|---|---|
| **Report Analysis** | `POST /api/analyze` | Upload (`fileId`, raw `text`, or `multipart/form-data`) → `ReportProcessingAgent` → `DataPrivacyAgent` → `MedicalAnalysisAgent` → `RiskAssessmentAgent` → `RecommendationAgent` → `AuditAgent` | Structured JSON, biomarkers vs. exact lab ranges, risk score (`0–100`), consultation questions, INR cost estimates, `agent_traces`, `scrub_report` |
| **Non-Medical Gatekeeper** | Non-clinical PDF/image/text | `ReportProcessingAgent` validates text & image content via Gemini Vision gatekeeper before any clinical agent runs | Fail-fast **HTTP `422 INVALID_MEDICAL_CONTENT`** (prevents hallucinations & wasted LLM tokens) |
| **10-Language Switching** | `POST /api/analyze/translate` | Re-localizes the already extracted structured analysis JSON without re-running OCR or file parsing | Instant switching across `en`, `te`, `hi`, `ta`, `kn`, `ml`, `bn`, `mr`, `gu`, `pa` |
| **Grounded AI Copilot** | `POST /api/chat` | Streams tokens via Server-Sent Events (SSE) strictly grounded in the PII-scrubbed report context; `voiceMode=true` returns concise spoken sentences | Real-time conversational answers with zero ungrounded speculation |
| **Voice Summary Playback** | `Listen to Summary` button | Smart client router (`useGeminiVoice.ts`) chooses native `te-IN` SpeechSynthesis when available or streams `POST /api/voice/speak` (`eleven_flash_v2_5`) with background chunk prefetching | Sub-second streaming start, `0 ms` cached replays (`v3:` key), instant cancellation |

### 3. Seven-Agent Clinical Intelligence Pipeline

MediScan AI isolates every responsibility behind a single `OrchestratorAgent` coordinator. **No agent invokes another agent directly**; all state flows through the orchestrator's `context` object, which records millisecond latency (`agentTraces`) and redaction stats (`scrub_report`) for live display in `AgentTraceWaterfall.tsx`.

```mermaid
flowchart TD
    C["Express Controller<br/>(analyze.controller.js)"] --> O["1. OrchestratorAgent<br/>Central coordinator · trace timer · fail-fast"]
    O --> RP["2. ReportProcessingAgent<br/>pdf-parse / Sharp / Tesseract.js OCR<br/>+ Gemini Vision non-medical gatekeeper"]
    RP -- "Non-medical content" --> ERR["HTTP 422 INVALID_MEDICAL_CONTENT<br/>(Pipeline halts immediately)"]
    RP -- "Valid clinical report" --> DP["3. DataPrivacyAgent<br/>Local regex PII redaction BEFORE LLM<br/>(Names, DOB, Phone, Aadhaar/PAN, Email, MRN, Address)"]
    DP --> MA["4. MedicalAnalysisAgent<br/>Gemini 2.5 Flash structured extraction<br/>(Biomarkers + exact lab reference intervals)"]
    MA --> RA["5. RiskAssessmentAgent<br/>Validates & normalizes 0–100 anomaly score<br/>and Low / Medium / High severity tier"]
    RA --> RC["6. RecommendationAgent<br/>Plain-language guidance, doctor questions,<br/>specialist routing & INR cost estimates"]
    RC --> AA["7. AuditAgent<br/>Non-blocking Prisma AuditLog persistence<br/>+ traceability & decision-support note"]
    AA --> RES["Structured JSON Response<br/>+ agent_traces + scrub_report"]
```

#### Agent Roster

| # | Agent | File | Core Responsibility |
|---|---|---|---|
| 1 | **OrchestratorAgent** | `backend/src/agents/orchestrator.agent.js` | Central entry point called by the controller. Coordinates sequential execution, tracks per-agent latency (`agentTraces`), resolves target language metadata, and enforces fail-fast guardrails. |
| 2 | **ReportProcessingAgent** | `backend/src/agents/reportProcessing.agent.js` | Extracts text via `pdf-parse` or `Sharp` + `Tesseract.js` OCR (`eng.traineddata`), detects report type, and runs the Gemini Vision gatekeeper that rejects invoices/receipts/non-clinical uploads (`HTTP 422`). |
| 3 | **DataPrivacyAgent** | `backend/src/agents/dataPrivacy.agent.js` | Performs **local, pre-inference PII scrubbing** before any text leaves the backend for Gemini. Emits a `scrub_report` detailing redaction counts. |
| 4 | **MedicalAnalysisAgent** | `backend/src/agents/medicalAnalysis.agent.js` | Calls Google Gemini 2.5 Flash with the PII-scrubbed text to extract structured biomarkers, units, exact laboratory reference intervals, and clinical explanations. |
| 5 | **RiskAssessmentAgent** | `backend/src/agents/riskAssessment.agent.js` | Cross-checks and normalizes risk scores (`0–100`) and condition tiers (`Low` / `Medium` / `High`) for consistency across the UI and heart ECG telemetry widget. |
| 6 | **RecommendationAgent** | `backend/src/agents/recommendation.agent.js` | Generates and validates actionable next steps, plain-language advice, copyable doctor consultation questions, and itemized Indian Rupee (INR) follow-up estimates. |
| 7 | **AuditAgent** | `backend/src/agents/audit.agent.js` | Writes a non-blocking audit trail record to `AuditLog` via Prisma and attaches traceability metadata without delaying the user response if logging fails. |

### 4. Low-Latency Streaming Voice & Telugu Fluency Architecture

To eliminate multi-second buffering stalls and stiff Telugu pronunciation, voice playback uses a **dual-route streaming architecture** split across `ResultsDashboard.tsx`, `useGeminiVoice.ts`, and `backend/src/routes/voice.routes.js`:

```mermaid
sequenceDiagram
    actor User
    participant RD as ResultsDashboard.tsx
    participant Hook as useGeminiVoice.ts
    participant Cache as v3 In-Memory LRU Cache
    participant Local as Browser SpeechSynthesis
    participant API as POST /api/voice/speak
    participant EL as ElevenLabs Flash v2.5

    User->>RD: Click "Listen to Summary"
    RD->>Hook: Concise spoken summary (Telugu <= 280 chars, వాడుక భాష)
    Hook->>Hook: splitIntoChunks(text, maxLen=220) (decimal/abbrev safe)

    alt language === "te" AND native te-IN voice present
        Hook->>Local: Sequential te-IN utterance (rate 0.94, pitch 1.0)
        Local-->>User: Instant native Telugu audio (~0 ms lag, 0 credits)
        Note over Hook,Local: Auto-falls through to ElevenLabs if chunk 0 errors before start
    else Other languages OR no native te-IN voice
        loop For each chunk i
            Hook->>Cache: Lookup v3:{lang}:{chunk}
            alt Cache hit
                Cache-->>User: Instant audio replay (0 ms)
            else Cache miss
                Hook->>API: Stream chunk i (AbortController wired)
                API->>API: prepareSpokenText() (units, ranges, 450-char cap)
                API->>EL: /stream?optimize_streaming_latency=3&output_format=mp3_22050_32
                EL-->>API: Chunked audio/mpeg stream
                API-->>Hook: Readable.fromWeb().pipe(res) (no full-buffer wait)
                Hook-->>User: Begin playing chunk i immediately
                Hook->>API: Prefetch chunk i+1 in background
                Hook->>Cache: Store completed chunk under v3 key
            end
        end
    end

    User->>Hook: Click "Stop Audio" or switch language
    Hook->>Hook: AbortController.abort() + isCancelledRef + speechSynthesis.cancel()
```

#### Key Voice Engineering Decisions

- **Concise Everyday Telugu Script (`ResultsDashboard.tsx`):** `buildVoiceSummary()` trims Telugu summaries to crisp conversational `వాడుక భాష` capped at `≤ 280` characters, using a decimal-safe sentence splitter and gracefully omitting missing fields.
- **Smart Native Telugu Routing (`useGeminiVoice.ts`):** `hasNativeTeluguVoice()` inspects `window.speechSynthesis.getVoices()` (waiting up to `350 ms` for Chrome/Edge `voiceschanged`) and prefers `Google తెలుగు`, `Shruti`, `Mohan`, or neural/natural `te` voices (`rate: 0.94`, `pitch: 1.0`, `lang: 'te-IN'`) for native fluency with zero latency and zero API credit burn.
- **Sentence Chunking & Background Prefetch (`useGeminiVoice.ts`):** `splitIntoChunks(text, 220)` plays chunk 1 immediately while pre-fetching chunk 2 in parallel, storing each chunk under `v3:${lang}:${chunkText}` (LRU cap `80`).
- **Low-Latency Streaming Backend (`backend/src/routes/voice.routes.js`):**
  - Uses **`eleven_flash_v2_5`** across all languages via `/stream?optimize_streaming_latency=3&output_format=mp3_22050_32` (`mp3_22050_32` cuts payload size significantly for fast first-byte delivery).
  - Applies `voice_settings: { stability: 0.40, similarity_boost: 0.75, speed: te ? 0.96 : 1.0 }`.
  - Sends `language_code` only for Flash v2.5-supported MediScan codes (`en`, `hi`, `ta`) and **intentionally omits it** for `te`, `kn`, `ml`, `bn`, `mr`, `gu`, and `pa` to prevent HTTP `400 unsupported_language`.
  - `prepareSpokenText()` strips markdown, normalizes clinical units (`mg/dL` → `mg per dL`, `g/dL` → `grams per dL`), converts numeric ranges (`70 - 100` → `70 to 100`) while keeping ISO dates (`2026-12-19`) intact, removes ellipses/extra newlines, and caps requests at **450 characters**.
  - Pipes upstream bytes directly via `Readable.fromWeb(response.body).pipe(res)` (`Content-Type: audio/mpeg`, `Cache-Control: no-store`, `Transfer-Encoding: chunked`, `X-Voice-Model: eleven_flash_v2_5`) with disconnect-safe cleanup (`res.on('close')` guarded by `!res.writableEnded`) and structured `{ fallback: true }` JSON on errors.
- **Clean Cancellation:** `AbortController`, `isCancelledRef`, and a monotonic `speakSessionRef` guarantee clicking **Stop Audio** or switching languages immediately stops audio, cancels pending prefetches, and prevents queued chunks from leaking.

#### Measured Local Streaming Benchmarks (`POST /api/voice/speak`)

| Scenario | Route | HTTP | TTFB | Total | Payload |
|---|---|---|---|---|---|
| Telugu sentence (direct) | `localhost:5000/api/voice/speak` | `200` | `894 ms` | `1204 ms` | `47,691 B` |
| Telugu sentence (via Next.js proxy) | `localhost:3000/api/voice/speak` | `200` | `272 ms` | `390 ms` | `30,033 B` |
| English sentence (direct) | `localhost:5000/api/voice/speak` | `200` | `231 ms` | `282 ms` | `14,046 B` |
| `>450`-char clinical markdown | `localhost:5000/api/voice/speak` | `200` | `526 ms` | `1138 ms` | `146,643 B` |

*Benchmarks captured on the local development stack (Windows, Node.js, live ElevenLabs Flash v2.5 streaming). Actual latency varies with network conditions and cold-start state.*

### 5. Data Model (Prisma + SQLite)

```mermaid
erDiagram
    User ||--o{ Report : uploads
    User ||--o{ Session : holds
    User ||--o{ AuditLog : triggers
    Report ||--o| AnalysisResult : produces

    User {
        int id PK
        string email UK
        string passwordHash
        string fullName
        string role
        boolean isVerified
        datetime lastLogin
    }
    Report {
        int id PK
        string fileId UK
        int userId FK
        string originalFilename
        string fileType
        float fileSizeKb
        datetime uploadedAt
        boolean isDeleted
    }
    AnalysisResult {
        int id PK
        string fileId UK
        int reportId FK
        string detected_condition
        int risk_score
        string condition_level
        string clinical_explanation
        string recommended_guidance
        string estimated_cost
        string extracted_metrics
        string detection_reasoning
        string ai_model_used
        int processing_time_ms
    }
    Session {
        int id PK
        int userId FK
        string sessionToken UK
        datetime expiresAt
        string ipAddress
    }
    AuditLog {
        int id PK
        int userId FK
        string action
        string resourceType
        string resourceId
        string additionalData
        datetime createdAt
    }
```

### 6. Security, Privacy & Deployment Topology

| Layer | Implementation |
|---|---|
| **Pre-Inference Privacy** | `DataPrivacyAgent` scrubs patient identifiers locally before Gemini API calls; `scrub_report` exposes redaction counts in the Privacy Audit Log tab. |
| **Input & Content Guardrails** | Multer enforces MIME allowlist (`PNG`, `JPG`, `WEBP`, `PDF`, `TXT`) and `40 MB` cap; `ReportProcessingAgent` rejects non-clinical files with `HTTP 422 INVALID_MEDICAL_CONTENT`. |
| **API & Transport Security** | `helmet` security headers, CORS rules, `express-rate-limit` (`analysisLimiter` / `generalLimiter`), JWT authentication, AES-256-CBC encryption utilities, and secret-redacted logging. |
| **Production Routing (`vercel.json`)** | Two Vercel services under one domain: `frontend` (Next.js) and `backend` (Express, `1024 MB` memory, `60 s` max duration, bundled `eng.traineddata`), with `/api/(.*)` rewritten to `backend`. |
| **Local Dev Routing** | Next.js `rewrites()` proxies `/api/:path*` to `http://localhost:5000/api/:path*` while `NEXT_PUBLIC_API_URL` stays empty for same-origin requests. |
| **Supported Languages (10)** | `en` (English), `te` (తెలుగు), `hi` (हिन्दी), `ta` (தமிழ்), `kn` (ಕನ್ನಡ), `ml` (മലയാളം), `bn` (বাংলা), `mr` (मराठी), `gu` (ગુજરાતી), `pa` (ਪੰਜਾਬੀ) — defined canonically in `backend/src/config/languages.js`. |

#### OWASP ZAP Baseline Security Scan

Run a non-intrusive passive baseline scan against the live deployment with Docker:

```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://mediscan-ai-fcfn.vercel.app/
```

---

## Project Structure

```text
MEDISCAN-AI-main/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma       # SQLite schema (User, Report, AnalysisResult, Session, AuditLog)
│   ├── src/
│   │   ├── agents/             # 7 specialized pipeline agents (Orchestrator -> Audit)
│   │   ├── config/             # Canonical 10-language definitions (languages.js)
│   │   ├── controllers/        # auth, upload, analyze, chat, feedback controllers
│   │   ├── middleware/         # audit logger, rate limiter, security validators
│   │   ├── routes/             # auth, upload, analyze, chat, voice, feedback/validation
│   │   ├── services/           # Gemini, Prisma DB, encryption, email services
│   │   ├── utils/              # OCR, PDF parser, error handler
│   │   └── index.js            # Express app entry point (Vercel serverless compatible)
│   ├── test-cases/             # Sample medical & non-medical reports
│   ├── eng.traineddata         # Bundled Tesseract English OCR model
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── app/                    # Next.js App Router layout, tokens, main page
│   ├── components/mediscan/    # UploadWorkbench, ResultsDashboard, AgentTraceWaterfall,
│   │                           # BiomarkerRangeBar, ReportGeminiChat, LanguageSelector, etc.
│   ├── hooks/                  # useGeminiVoice.ts (chunk prefetch + native te-IN + v3 cache)
│   ├── lib/                    # Typed API client & biomarker reference-range parser
│   ├── next.config.mjs         # Security headers & local /api/* rewrite to :5000
│   └── package.json
├── docs/images/                # Interface screenshots for documentation
├── vercel.json                 # Multi-service Vercel deployment & /api/* rewrite config
└── README.md
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `20.x` or `22.x`
- **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)
- *(Optional)* **ElevenLabs API Key** for streamed cloud TTS (`POST /api/voice/speak`)

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set your `GOOGLE_API_KEY`, `SECRET_KEY` (64-char random string), and `ENCRYPTION_KEY` (64-char hex string), then initialize the SQLite database and start the server:

```bash
npx prisma db push
npm run dev
```
The backend runs at **http://localhost:5000** (`GET /api/health`).

### 2. Frontend Setup
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:3000** in your browser. Next.js proxies `/api/*` directly to `http://localhost:5000/api/*`.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service health check (runtime, Node version, serverless flag, uptime) |
| `GET` | `/api/analyze/samples` | Returns repository test cases (`blood-cbc`, `diabetes-hba1c`, `non-medical-check`) |
| `POST` | `/api/upload` | Upload medical report (`PNG`, `JPG`, `WEBP`, `PDF`, `TXT`, up to 40 MB) |
| `POST` | `/api/analyze` | Run 7-agent pipeline via `{ fileId }`, raw `{ text, filename }`, or `multipart/form-data` |
| `POST` | `/api/analyze/translate` | Re-localize a cached analysis JSON across any of the 10 supported languages |
| `GET` | `/api/results/:fileId` | Retrieve saved analysis result |
| `POST` | `/api/chat` | Real-time SSE streaming copilot grounded in the active scrubbed report |
| `POST` | `/api/voice/speak` | Low-latency streaming TTS (`eleven_flash_v2_5`, `mp3_22050_32`, `audio/mpeg`) |
| `GET` / `POST` | `/api/feedback` | Retrieve or submit post-analysis user feedback |
| `GET` | `/api/validation/metrics` | Retrieve clinical validation scorecard metrics |
| `POST` | `/api/validation/record` | Record validation evaluation metric |
| `POST` | `/api/auth/signup` | User registration |
| `POST` | `/api/auth/login` | User authentication |

---

## Environment Variables

| Variable | Service | Required | Description |
|---|---|---|---|
| `GOOGLE_API_KEY` | Backend | Yes | Google Gemini API key from Google AI Studio |
| `GEMINI_MODEL` | Backend | No | Gemini model name (default: `gemini-2.5-flash`) |
| `DATABASE_URL` | Backend | Yes | Prisma database URL (default: `file:./dev.db`) |
| `SECRET_KEY` | Backend | Yes | JWT signing secret |
| `ENCRYPTION_KEY` | Backend | Yes | 64-character hex key for AES-256-CBC |
| `ELEVENLABS_API_KEY` | Backend | Optional | ElevenLabs key for streamed `/api/voice/speak` TTS (falls back gracefully if unset) |
| `ELEVENLABS_VOICE_ID` | Backend | Optional | Custom ElevenLabs voice ID override |
| `NEXT_PUBLIC_API_URL` | Frontend | No | Leave empty for same-origin `/api/*` routing (Vercel rewrite / Next.js dev proxy) |

---

> **Decision-Support Aid Only:** MediScan AI translates medical report terminology for educational understanding and does not provide a medical diagnosis. Always review findings with a qualified physician.

**CREATED BY BMS** · Licensed under MIT
