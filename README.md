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

### 1. High-Level Multi-Service Architecture

MediScan AI runs as a **decoupled full-stack multi-service application** hosted under a single Vercel domain with same-origin `/api/*` routing, zero-retention PII scrubbing, 10-language native localization, and a dual-layer conversational voice engine.

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                     FRONTEND (Next.js / React / TS)                      │
│  • Editorial UI (EB Garamond + Inter + Indic Noto Sans fonts)            │
│  • 3D DNA Double-Helix & Risk-Reactive Heart ECG Canvas (60fps)          │
│  • Upload Workbench (PDF / Image / Text / Sample Presets)                │
│  • 10-Language Selector Pill + Audio Cache (Map: v2:lang:hash)           │
│  • useGeminiVoice Hook (Web Speech API In + Audio / SpeechSynthesis Out) │
│  • Real-Time SSE Streaming Chat Drawer (ReportGeminiChat)                │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    │ Same-Origin HTTPS (/api/*)
┌───────────────────────────────────▼──────────────────────────────────────┐
│                  BACKEND (Node.js / Express Serverless)                  │
│                                                                          │
│  1. POST /api/analyze ──────────► 7-Agent Sequential Pipeline            │
│     • OrchestratorAgent           (Latency trace & fail-fast guardrails) │
│     • ReportProcessingAgent       (pdf-parse / Sharp / Tesseract.js OCR  │
│                                    + Gemini Vision Non-Medical Gatekeeper│
│                                    -> blocks non-medical files HTTP 422) │
│     • DataPrivacyAgent            (Local regex PII redaction pre-LLM)    │
│     • MedicalAnalysisAgent        (Biomarker + exact lab range parsing)  │
│     • RiskAssessmentAgent         (0–100 anomaly score & Low/Med/High)   │
│     • RecommendationAgent       (Plain guidance, questions, INR costs) │
│     • AuditAgent                  (Traceability & decision-support note) │
│                                                                          │
│  2. POST /api/analyze/translate ► Fast Post-Analysis Language Switching  │
│     • Re-localizes cached JSON across 10 languages without re-running OCR│
│                                                                          │
│  3. POST /api/chat ─────────────► Grounded SSE Streaming Copilot         │
│     • Uses Gemini 2.5 Flash strictly grounded in PII-scrubbed report     │
│     • voiceMode=true emits natural 2–3 spoken sentences (వాడుక భాష)     │
│                                                                          │
│  4. POST /api/voice/speak ──────► Expressive Conversational TTS Layer    │
│     • Primary: ElevenLabs API (Multilingual v2 for Telugu/Indic,         │
│       Flash v2.5 fallback for ultra-low latency & lower credit usage)    │
│     • Secondary Fallback: Browser window.speechSynthesis (locale-aware)  │
└──────────────────────────────────────────────────────────────────────────┘
                                    │
          ┌─────────────────────────┴──────────────────────────┐
          ▼                                                    ▼
┌──────────────────────┐                            ┌──────────────────────┐
│ Google Gemini 2.5    │                            │ ElevenLabs TTS API   │
│ Flash API            │                            │ • Multilingual v2    │
│ • Vision Gatekeeper  │                            │ • Flash v2.5         │
│ • Structured JSON    │                            │ • audio/mpeg stream  │
│ • 10-Lang Reasoning  │                            │   (50% lower credit  │
│ • SSE Streaming Chat │                            │    on Flash v2.5)    │
└──────────────────────┘                            └──────────────────────┘
```

## Multi-Agent Architecture

Midiscanai uses a Multi-Agent AI system where specialized agents handle
distinct responsibilities. All agents are coordinated by the Orchestrator.

### Total Agent Count: 7

### Agent Roster

| Agent Name | File | Responsibility |
|---|---|---|
| OrchestratorAgent | `backend/src/agents/orchestrator.agent.js` | Central coordinator for the entire AI analysis pipeline, delegating tasks in sequence and collecting results. |
| ReportProcessingAgent | `backend/src/agents/reportProcessing.agent.js` | Handles file reading, text extraction, report type detection, and basic document validation. |
| DataPrivacyAgent | `backend/src/agents/dataPrivacy.agent.js` | HIPAA-compliant PII scrubbing before any medical text is sent to an external AI API. |
| MedicalAnalysisAgent | `backend/src/agents/medicalAnalysis.agent.js` | Calls the Google Gemini API with the scrubbed medical text and returns the raw structured analysis. |
| RiskAssessmentAgent | `backend/src/agents/riskAssessment.agent.js` | Validates, corrects, and enhances risk scores and ensures condition levels are consistent. |
| RecommendationAgent | `backend/src/agents/recommendation.agent.js` | Reviews medical analysis and risk results, generating/validating specific guidance and cost. |
| AuditAgent | `backend/src/agents/audit.agent.js` | Records a detailed non-blocking audit trail for every analysis request to the database. |

### Agent Communication Flow

```
Controller → OrchestratorAgent → ReportProcessingAgent
                             → DataPrivacyAgent
                             → MedicalAnalysisAgent
                             → RiskAssessmentAgent
                             → RecommendationAgent
                             → AuditAgent
                            ← Collects all results
Controller ← Final structured result
```

### Architecture Overview

The Multi-Agent design ensures separation of concerns — each agent has
one job, making the system easier to debug, test, and extend. The
Orchestrator coordinates all agents and is the only entry point from
the Express controller. No agent calls another agent directly except
through the Orchestrator's context object.

---

## Project Structure

```text
MEDISCAN-AI-main/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── agents/           # 7 specialized pipeline agents
│   │   ├── controllers/      # auth, upload, analyze controllers
│   │   ├── middleware/       # audit, rate limiter, security
│   │   ├── routes/           # Express API routes
│   │   ├── services/         # Gemini, Prisma DB, encryption, email
│   │   └── utils/            # OCR, PDF parser, error handler
│   ├── test-cases/           # Real sample medical & non-medical reports
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── app/                  # Next.js layout, global tokens, main page
│   ├── components/mediscan/  # Modular UI & bio-visualization components
│   ├── lib/
│   │   ├── api/mediscan.ts   # Typed backend API client
│   │   └── biomarkers.ts     # Reference-range parser
│   ├── tailwind.config.ts
│   └── package.json
├── docs/images/              # Interface screenshots for documentation
└── README.md
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `20.x` or `22.x`
- **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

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
Open **http://localhost:3000** in your browser.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/analyze/samples` | Returns repository test cases (`blood-cbc`, `diabetes-hba1c`, `non-medical-check`) |
| `POST` | `/api/upload` | Upload medical report (`PNG`, `JPG`, `PDF`, `TXT`) |
| `POST` | `/api/analyze` | Run 7-agent pipeline via `{ fileId }`, raw `{ text, filename }`, or `multipart/form-data` |
| `GET` | `/api/results/:fileId` | Retrieve saved analysis result |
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
| `NEXT_PUBLIC_API_URL` | Frontend | Yes | Backend API base URL (default: `http://localhost:5000`) |

---

> **Decision-Support Aid Only:** MediScan AI translates medical report terminology for educational understanding and does not provide a medical diagnosis. Always review findings with a qualified physician.

**CREATED BY BMS** · Licensed under MIT
