# SEVA SATHI - **Your Benefits. Your Documents. Your Next Step.**



A plain-language government-benefits discovery, eligibility verification, document readiness, and application-preparation platform for Indian citizens and Common Service Centre (CSC) / family operators.

---

## Live Deployment

- **Frontend (Vercel):** https://seva-sathi-two.vercel.app
- **Backend API (Render):** https://sevasathi-ria3.onrender.com
- **API Health Check:** https://sevasathi-ria3.onrender.com/api/v1/health

---

## Project Description

Government welfare schemes are often spread across multiple portals with complex eligibility wording and unclear document requirements. **SEVA SATHI** simplifies that journey into one accessible, multilingual workspace:

1. **Discover** relevant Central and Maharashtra State schemes across 7 approved citizen categories and 21 configurable occupations (with custom `Other` support).
2. **Verify eligibility deterministically** using a Python rule engine (`PASS` / `FAIL` / `UNKNOWN` — self-reported answers are honestly flagged as `NEEDS_VERIFICATION`, never presented as government approval).
3. **Prepare documents** with dynamic checklists, dependency ordering, consistency checks, and privacy-first in-memory upload validation.
4. **Get guided help** through **STARK AI**, a Gemini-powered assistant grounded in the verified scheme catalog, paired with a deterministic one-question-at-a-time interview flow.
5. **Take action** with print-ready A4 preparation papers (application blueprint, document checklist, and step-by-step application guide) linking directly to official government portals and helplines.

---

## Features

### Scheme Discovery & Deterministic Eligibility
- Curated catalog of **24 schemes** (**14 Central** + **10 Maharashtra State**) with official `https` government source links, verification dates, and `needs_confirmation` notes where public sources conflict.
- Search and filter by keyword, citizen category, occupation, jurisdiction, level (`central` / `state`), and state.
- Deterministic Python eligibility engine — **AI never overrides rule-engine decisions**.
- Evaluates against either a saved citizen profile or temporary interview facts without forcing sign-up.

### Citizen Profile Management
- **6-section guided onboarding** + review step with responsive desktop sidebar / mobile horizontal navigation, edit, export, and delete flows.
- Opt-in tab-local draft autosave (`sessionStorage`) that resumes after reload and clears on submit/discard (explicitly reports storage failures).
- Consent-gated sensitive fields (category/disability): withdrawing consent strips sensitive answers and blocks subsequent STARK-linked requests.
- Profile completion measures basic info separately from sensitive details and document possession.
- Browser-held `X-Profile-Token` ownership model (server stores SHA-256 hashes only — no password/login system).

### Document Validation & Application Readiness
- Dynamic document checklists, prerequisite dependency DAG, and consistency checks across schemes.
- Memory-only file validation (`POST /api/v1/documents/validate-upload`) checking PDF/JPG/PNG magic bytes, size limits, and SHA-256 duplicates — **no disk storage, no OCR, no identity verification**.
- Readiness score, error-prevention tips, deadline overview, and Markdown / JSON / Blueprint exports.
- Print-ready A4 preparation documents (`OfficialDocument.tsx`) for application plans, checklists, and guides (explicitly marked as preparation papers, not official certificates or approvals).

### STARK AI & Guided Interview
- Powered by **Google Gemini** via the official `google-genai` SDK (`gemini-3.5-flash-lite` default).
- Supports 5 capabilities: `scheme_blueprint`, `document_guide`, `journey_map`, `language_translator`, and `readiness_report`.
- Rule-driven one-question-at-a-time interview (`POST /api/v1/stark/chat` with `interview`): Python picks the next needed fact; Gemini only extracts structured facts from free text; tapped answers use zero AI.
- Transparent **12-state processing indicator** (`StarkAIProcessingManager` + `StarkAILoader`) showing real elapsed time and reported stages only — no fabricated percentages or simulated backend substeps.
- Honest degradation: when `GEMINI_API_KEY` is omitted, STARK AI reports `blocked_no_api_key` while all deterministic features continue working.

### Accessibility, Multilingual & Assisted Mode
- **3 languages:** English (`en`), Marathi (`mr`), and Hindi (`hi`) across UI copy, catalog records, and STARK AI responses.
- Browser **Read Aloud** and voice input (Chrome/Edge).
- **CSC / Family Assisted Mode** (`/csc`) using scoped, revocable helper sessions protected by `X-Assisted-Token` (SHA-256 hashed server-side).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js `^15.3.0` (App Router), React `^19.0.0`, TypeScript `^5.8.0`, Tailwind CSS `^4.1.0` (`@tailwindcss/postcss`) |
| **Backend** | Python `3.12` / `3.13`, FastAPI `>=0.115.0,<1.0.0`, Uvicorn `>=0.32.0,<1.0.0`, Pydantic v2 `>=2.9.0,<3.0.0` |
| **Database** | PostgreSQL (`psycopg[binary,pool] >=3.2.0,<4.0.0`) with automatic `sslmode=require` for non-local hosts; in-memory adapter for offline tests |
| **AI Integration** | Google Gemini API via `google-genai >=1.0.0,<2.0.0` (default model: `gemini-3.5-flash-lite`) |
| **Config & Security** | `python-dotenv >=1.0.0,<2.0.0`, strict Pydantic validation (`extra="forbid"`), XSS sanitization, CSP headers, CORS allowlist, security headers, per-IP rate limits, SHA-256 token hashing |
| **Testing** | Python `unittest` (backend offline + live PostgreSQL suites), Node.js built-in test runner (`node --test`, frontend), TypeScript `tsc --noEmit` |
| **Deployment & Tooling** | Vercel (frontend), Render (backend + PostgreSQL), Node.js `>=20.9.0` combined dev launcher (`scripts/dev.mjs`) |

---

## Project Structure

```text
Sevasathi/
├── package.json                    # Root scripts: dev, typecheck, build
├── scripts/
│   └── dev.mjs                     # Starts both backend (8000) and frontend (3000)
├── back-end/                       # FastAPI backend
│   ├── .env.example                # Environment variable template (no secrets)
│   ├── requirements.txt            # Python dependencies
│   └── app/
│       ├── main.py                 # FastAPI entrypoint, CORS, security headers, limits, DB lifespan
│       ├── core/                   # config.py, constants.py, errors.py, limits.py, ownership.py, security.py
│       ├── api/                    # health, metadata, profiles, schemes, documents, stark, readiness, assisted, modules
│       ├── modules/
│       │   ├── scheme_catalog/     # 14 Central + 10 Maharashtra schemes JSON + manage.py CLI
│       │   ├── eligibility_engine/ # Deterministic PASS / FAIL / UNKNOWN evaluator
│       │   ├── document_validation/# Dynamic checklist, dependency DAG & in-memory upload validator
│       │   ├── stark_ai/           # Gemini client, prompts, interview & blueprint generators
│       │   └── readiness/          # Readiness score, deadlines & exports
│       ├── repositories/           # base, memory_adapter, postgres_db, postgres_adapter, assisted_adapter
│       ├── schemas/                # Strict Pydantic v2 request/response models
│       ├── services/               # Localization (EN/MR/HI) & profile service
│       └── tests/                  # Offline unit/E2E suites + PostgreSQL integration tests
└── front-end/                      # Next.js 15 frontend
    ├── .env.example                # Frontend env template
    ├── next.config.ts              # Build-time CSP (connect-src from NEXT_PUBLIC_API_BASE_URL) & headers
    ├── public/                     # Brand assets, STARK stickers, CC-licensed photos & video
    ├── src/
    │   ├── app/                    # /, /profile, /schemes, /stark, /readiness, /apply, /csc, /credits
    │   ├── components/             # UI components, wizards, SchemeBrowser, StarkWorkspace, OfficialDocument
    │   ├── lib/                    # api.ts, profiles.ts, speech.ts, profileForm.ts, starkProcessing.ts, i18n/
    │   └── types/                  # TypeScript models matching backend schemas
    └── tests/                      # profile-form.test.mjs, stark-processing.test.mjs
```

### Approved 7 Citizen Categories

1. Women
2. Children and Adolescents
3. Students and Youth
4. Farmers and Agricultural Workers
5. Unorganised and Daily-Wage Workers
6. Senior Citizens
7. Persons with Disabilities

---

## Local Setup Instructions

### Prerequisites
- **Node.js** `20.9` or newer
- **Python** `3.12` or `3.13`
- **Git**

> Virtual environments, `node_modules`, and `.next` caches are OS-specific. Recreate them when moving between Windows and macOS.

### 1. Clone the Repository

```sh
git clone https://github.com/<your-username>/<your-repo>.git
cd Sevasathi
```

### 2. Install Dependencies & Create Env Files

#### macOS / Linux
```sh
python3.12 -m venv back-end/.venv
back-end/.venv/bin/python -m pip install -r back-end/requirements.txt
npm --prefix front-end ci

test -f back-end/.env || cp back-end/.env.example back-end/.env
```

#### Windows (PowerShell)
```powershell
py -3.12 -m venv back-end/.venv
& back-end/.venv/Scripts/python.exe -m pip install -r back-end/requirements.txt
npm --prefix front-end ci

if (!(Test-Path back-end/.env)) { Copy-Item back-end/.env.example back-end/.env }
```

> **Windows tip:** If `py -3.12` reports no suitable runtime found, check installed Python paths with `where.exe python` and invoke your Python 3.12 or 3.13 executable directly (for example, `& "C:\Users\<You>\AppData\Local\Programs\Python\Python313\python.exe" -m venv back-end/.venv`).

### 3. Configure Environment Variables

#### Backend (`back-end/.env` — copied from `back-end/.env.example`)
| Variable | Purpose | Default / Notes |
|---|---|---|
| `APP_NAME` | API service title | `SEVA SATHI API` |
| `APP_ENV` | Runtime mode (`development` or `production`) | `development` (`production` disables `/docs`) |
| `API_V1_PREFIX` | Route prefix | `/api/v1` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed frontend origins (no trailing `/`) | `http://localhost:3000,http://127.0.0.1:3000` |
| `DATABASE_BACKEND` | `postgresql` or `unconfigured` (in-memory) | Use `unconfigured` only for offline testing |
| `DATABASE_URL` | PostgreSQL connection string | Required when `DATABASE_BACKEND=postgresql`. Use Render's **External URL** locally (`sslmode=require` is enforced automatically for non-local hosts) and **Internal URL** on Render |
| `GEMINI_API_KEY` | Google Gemini API key | Optional; without it, STARK AI reports `blocked_no_api_key` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |

#### Frontend (`front-end/.env.local` — optional, copied from `front-end/.env.example`)
| Variable | Purpose | Default / Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Full backend API base URL (no trailing `/`) | `http://127.0.0.1:8000/api/v1` |

> **Security:** Never commit `.env` files, `DATABASE_URL`, or `GEMINI_API_KEY`. Never place secrets in `front-end/` or `NEXT_PUBLIC_*` variables.

### 4. Start Both Servers

From the project root (no root-level `npm install` needed):

```sh
npm run dev
```

- **Frontend:** http://127.0.0.1:3000
- **Backend API:** http://127.0.0.1:8000
- **Interactive API Docs (dev only):** http://127.0.0.1:8000/docs

[scripts/dev.mjs](scripts/dev.mjs) checks that ports `3000` and `8000` are free, starts both servers with hot reload, and stops both on `Ctrl+C` or if either exits.

### 5. Production Build Check

```sh
npm run typecheck
npm run build
npm --prefix front-end run start
```

Run the backend separately **without `--reload`** in production:

```sh
cd back-end
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

---

## Deployment (Render + Vercel)

### Backend on Render (Web Service)
- **Root Directory:** `back-end`
- **Runtime:** Python 3 (set `PYTHON_VERSION` env var to `3.12.8` or `3.13.x`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT` *(single worker; no `--reload`)*
- **Health Check Path:** `/api/v1/health`
- **Region:** Match your existing Render PostgreSQL region when using the Internal Database URL.
- **Environment Variables:** `APP_NAME`, `APP_ENV=production`, `API_V1_PREFIX=/api/v1`, `DATABASE_BACKEND=postgresql`, `DATABASE_URL` (Internal URL), `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `CORS_ALLOWED_ORIGINS=https://<your-app>.vercel.app` (no trailing `/`).

Verify by opening `https://<your-backend>.onrender.com/api/v1/health` and confirming `"status": "healthy"`, `"database_connected": true`, and `"gemini_configured": true`.

### Frontend on Vercel
- **Framework Preset:** Next.js
- **Root Directory:** `front-end`
- **Environment Variable** (Type: **Config**):
  - `NEXT_PUBLIC_API_BASE_URL` = `https://<your-backend>.onrender.com/api/v1`
  - Must include `https://` and `/api/v1`, with **no trailing `/`**.
- **Redeploy after changing:** [front-end/next.config.ts](front-end/next.config.ts) reads `NEXT_PUBLIC_API_BASE_URL` at **build time** to configure the Content Security Policy (`connect-src`).

---

## Database Schema (PostgreSQL `public` Schema)

Tables are created idempotently at startup (`CREATE TABLE IF NOT EXISTS` and `ADD COLUMN IF NOT EXISTS`; zero `DROP TABLE` / `TRUNCATE`):

`citizen_categories` (7), `occupations` (21), `document_types` (12), `schemes` (24), `citizen_profiles` (includes `details JSONB`), `profile_categories`, `profile_occupations`, `profile_documents`, `eligibility_evaluations`, and `assisted_sessions` (stores SHA-256 token hashes only).

If PostgreSQL is unreachable at startup, `/api/v1/health` returns `503` and the backend retries every 30 seconds — it never silently falls back to memory.

---

## API Overview (`/api/v1`)

| Area | Endpoints |
|---|---|
| **Health & Metadata** | `GET /health`, `GET /metadata`, `GET /modules/status` |
| **Citizen Profiles** | `POST /profiles/validate`, `POST /profiles` *(returns `owner_token` once)*, `GET\|PUT\|DELETE /profiles/{id}`, `GET /profiles/{id}/export`, `GET /profiles/{id}/stark-context` |
| **Schemes & Eligibility** | `GET /schemes` (`?q=&category=&occupation=&jurisdiction=&level=central\|state&state=`), `GET /schemes/{id}`, `POST /eligibility/evaluate` |
| **Documents** | `POST /documents/analyze`, `POST /documents/validate-upload` *(memory-only PDF/JPG/PNG check)* |
| **STARK AI** | `GET /stark/status`, `POST /stark/blueprint`, `POST /stark/generate`, `POST /stark/chat` |
| **Readiness & Deadlines** | `POST /readiness/report`, `POST /readiness/export?format=markdown\|json\|blueprint`, `GET /deadlines` |
| **Assisted Mode** | `POST /assisted/sessions`, `GET /assisted/sessions/{id}`, `POST /assisted/sessions/{id}/revoke`, `GET /assisted/sessions/{id}/readiness` *(requires `X-Assisted-Token`)* |

- Saved-profile routes require the `X-Profile-Token` header (unrecoverable if lost).
- Per-IP rate limits (in-process, per minute): **12** AI requests, **10** new profiles, **10** new helper sessions, **20** file checks.

---

## Updating the Scheme Catalog

Run from `back-end/` (only official `https` government URLs are accepted; restart the backend to load changes into PostgreSQL):

```sh
.venv/bin/python -m app.modules.scheme_catalog.manage validate
.venv/bin/python -m app.modules.scheme_catalog.manage add new-scheme.json
.venv/bin/python -m app.modules.scheme_catalog.manage update changed-scheme.json          # preview diff
.venv/bin/python -m app.modules.scheme_catalog.manage update changed-scheme.json --apply  # save changes
```

*(On Windows, replace `.venv/bin/python` with `.venv\Scripts\python.exe`.)*

---

## Running Tests

### Backend (offline — macOS / Linux)
```sh
cd back-end
DATABASE_BACKEND=unconfigured DATABASE_URL= GEMINI_API_KEY= .venv/bin/python -m unittest \
  app.tests.test_phase1 app.tests.test_phase2 app.tests.test_phase3 app.tests.test_phase4 \
  app.tests.test_phase5_e2e app.tests.test_reliability app.tests.test_security app.tests.test_chat \
  app.tests.test_interview app.tests.test_profile_management
```

### Backend (offline — Windows PowerShell)
```powershell
cd back-end
$env:DATABASE_BACKEND="unconfigured"; $env:DATABASE_URL=""; $env:GEMINI_API_KEY=""
& .venv\Scripts\python.exe -m unittest `
  app.tests.test_phase1 app.tests.test_phase2 app.tests.test_phase3 app.tests.test_phase4 `
  app.tests.test_phase5_e2e app.tests.test_reliability app.tests.test_security app.tests.test_chat `
  app.tests.test_interview app.tests.test_profile_management
```

### Backend (PostgreSQL integration — point at a test DB)
```sh
RUN_DB_TESTS=1 DATABASE_BACKEND=postgresql DATABASE_URL=postgresql://... .venv/bin/python -m unittest app.tests.test_postgres_integration
```

### Frontend Tests, Typecheck & Build
```sh
npm --prefix front-end test
npm run typecheck
npm run build
```

---

## Known Scope, Privacy & Attribution

- **Scheme data:** 14 Central and 10 Maharashtra State schemes reviewed from public pages (not a live government feed). Other states do not have state-level schemes yet. Schemes marked `needs_confirmation` note what to verify.
- **Documents:** Upload checks validate file type, size, and duplicates only — files are not read, OCR'd, stored, or verified.
- **Voice:** Uses browser speech APIs (input works in Chrome and Edge; device voices are required for Marathi/Hindi speech output).
- **Applying:** `/apply` prepares your checklist, steps, portal link, and helpline; final submission always happens on the official government portal.
- **Accounts:** No login/account recovery system; profiles open only in the browser holding the `X-Profile-Token`.
- **Privacy:** Never enter Aadhaar, PAN, bank account numbers, or OTPs. STARK sends questions and the relevant scheme context to Google Gemini.
- **Media attribution:** Keep the `/credits` page for Wikimedia Commons Creative Commons photos in `front-end/public/people` (add new photos in `front-end/src/lib/photos.ts` with 480px and 960px variants), and keep the homepage film's CC BY-SA 3.0 credit in the site footer.
