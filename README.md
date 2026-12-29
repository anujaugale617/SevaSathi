# SEVA SATHI — Your Benefits. Your Documents. Your Next Step.

Plain-language government-benefits discovery, eligibility verification, document intelligence, and application-readiness platform for citizens and CSC operators.

---

## Architecture & Folder Structure

```text
Sevasathi/
├── back-end/                       # Python, FastAPI, Pydantic, psycopg, google-genai
│   ├── .env.example                # Environment variable template (no real secrets)
│   ├── requirements.txt
│   └── app/
│       ├── main.py                 # FastAPI entrypoint, CORS, security headers, size limits
│       ├── core/                   # config.py (.env loader), constants.py (7 categories), security.py
│       ├── api/                    # health, metadata, profiles, schemes, documents, stark, readiness, assisted, modules
│       ├── modules/
│       │   ├── scheme_catalog/     # 14 traceable Central schemes (myScheme & official .gov.in refs)
│       │   ├── eligibility_engine/ # Deterministic Python PASS / FAIL / UNKNOWN evaluator
│       │   ├── document_validation/# Dynamic checklist, dependency DAG, consistency & upload validator
│       │   ├── stark_ai/           # STARK AI (5 capabilities + live google-genai Gemini wrapper)
│       │   └── readiness/          # Readiness score, error prevention, deadlines & MD/JSON exports
│       ├── repositories/           # base, memory_adapter (offline), postgres_db, postgres_adapter, assisted_adapter
│       ├── schemas/                # Strict Pydantic v2 models (extra="forbid" + XSS checks)
│       ├── services/               # Localization (EN/MR/HI) & profile readiness scoring
│       └── tests/                  # Phase 1–5 + PostgreSQL integration tests (33 offline + live PG)
└── front-end/                      # Next.js 15, React 19, TypeScript, Tailwind CSS v4
    ├── .env.example
    └── src/
        ├── app/                    # /, /citizen, /profile, /schemes, /stark, /readiness, /csc
        ├── components/             # Header, Footer, LanguageSwitcher, Wizard, SchemeFinder, StarkWorkspace, ReadinessWorkspace, VoiceAssistantBar
        ├── lib/                    # api.ts, constants.ts, LanguageContext, i18n/{en,mr,hi}
        └── types/                  # TypeScript models matching backend schemas
```

---

## Approved 7 Citizen Categories

1. Women
2. Children and Adolescents
3. Students and Youth
4. Farmers and Agricultural Workers
5. Unorganised and Daily-Wage Workers
6. Senior Citizens
7. Persons with Disabilities

*(16 configurable occupations are supported with multi-select plus custom `Other` occupation input.)*

---

## Environment Variables

### Backend (`back-end/.env` — copy from `back-end/.env.example`)
| Variable | Purpose | Notes |
|---|---|---|
| `APP_NAME` | API service title | Default: `SEVA SATHI API` |
| `APP_ENV` | `development` or `production` | Disables `/docs` in `production` |
| `API_V1_PREFIX` | Route prefix | Default: `/api/v1` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed origins | Default: `http://localhost:3000,http://127.0.0.1:3000` |
| `DATABASE_BACKEND` | `unconfigured` (in-memory) or `postgresql` | Switching to `postgresql` requires `DATABASE_URL` |
| `DATABASE_URL` | PostgreSQL connection URL | External Render URL locally (`sslmode=require` enforced automatically for non-local hosts); Internal URL when hosted on Render |
| `GEMINI_API_KEY` | Google Gemini API key | Optional; when empty, STARK AI honestly reports `blocked_no_api_key` |
| `GEMINI_MODEL` | Gemini model ID | Default: `gemini-3.5-flash-lite` |

### Frontend (`front-end/.env.local` — optional, copy from `front-end/.env.example`)
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | Backend base URL (default: `http://127.0.0.1:8000/api/v1`) |

> **Security:** Never commit `.env` files, database URLs, or API keys. Never place `DATABASE_URL` or `GEMINI_API_KEY` in `front-end/`.

---

## Local Setup & Startup

### 1. Backend (`http://127.0.0.1:8000`)
```powershell
cd back-end
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Copy .env.example to .env and configure DATABASE_BACKEND / DATABASE_URL / GEMINI_API_KEY
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend (`http://localhost:3000`)
```powershell
cd front-end
npm install
npm run dev
```
For production mode:
```powershell
npm run build
npm run start
```

---

## PostgreSQL Setup (Render `public` Schema)

Tables created idempotently (`CREATE TABLE IF NOT EXISTS`, zero `DROP TABLE`/`TRUNCATE`):
`citizen_categories` (7), `occupations` (16), `document_types` (12), `schemes` (14), `citizen_profiles`, `profile_categories`, `profile_occupations`, `profile_documents`, `eligibility_evaluations`, and `assisted_sessions` (stores SHA-256 token hashes only).

To initialize or re-seed safely:
```powershell
cd back-end
.\.venv\Scripts\python.exe -c "from app.core.config import get_settings; from app.repositories.postgres_db import init_schema_and_seed; print(init_schema_and_seed(get_settings().database_url))"
```

---

## API Overview (`/api/v1`)

- **Health & Metadata:** `GET /health`, `GET /metadata`, `GET /modules/status`
- **Citizen Profiles:** `POST /profiles/validate`, `POST /profiles`, `GET /profiles`, `GET /profiles/{id}`, `PUT /profiles/{id}`, `DELETE /profiles/{id}`
- **Scheme Discovery & Eligibility:** `GET /schemes` (`?q=&category=&occupation=&jurisdiction=`), `GET /schemes/{id}`, `POST /eligibility/evaluate`
- **Document Intelligence:** `POST /documents/analyze`, `POST /documents/validate-upload` (memory-only PDF/JPG/PNG magic-byte & SHA-256 check; no disk write, no OCR)
- **STARK AI:** `GET /stark/status`, `POST /stark/blueprint`, `POST /stark/generate` (EN/MR/HI via `google-genai`; never overrides Python eligibility)
- **Readiness & Deadlines:** `POST /readiness/report`, `POST /readiness/export?format=markdown|json`, `GET /deadlines`
- **CSC / Family Assisted Mode:** `POST /assisted/sessions`, `GET /assisted/sessions/{id}`, `POST /assisted/sessions/{id}/revoke`, `GET /assisted/sessions/{id}/readiness` (requires `X-Assisted-Token` header)

---

## Running Tests

### Offline Regression & E2E Suite (33 tests — Phases 1–5)
```powershell
cd back-end
.\.venv\Scripts\python.exe -m unittest app.tests.test_phase1 app.tests.test_phase2 app.tests.test_phase3 app.tests.test_phase4 app.tests.test_phase5_e2e -v
```

### Live Render PostgreSQL Integration Suite (5 tests)
```powershell
cd back-end
.\.venv\Scripts\python.exe -m unittest app.tests.test_postgres_integration -v
```

### Frontend Typecheck & Build
```powershell
cd front-end
npm run typecheck
npm run build
```

---

## Hackathon Demo Guide (Synthetic Data Only)

Walk through the complete 9-step citizen journey in ~4 minutes:

| Persona | Profile Setup | Scheme(s) | Expected Deterministic Outcome |
|---|---|---|---|
| **1. Ramesh Demo** (Farmer, 38, Pune Rural, BPL, Rs. 1,40,000, `land_record` missing) | Create on `/profile` | `PM-KISAN` | Without follow-ups: `More Information Required`. After answering `owns_cultivable_land=Yes`, govt/professional exclusions `No`: **`Eligible`**; Readiness: **`Blocked by Prerequisites`** (`land_record` missing). |
| **2. Sunita Demo** (Woman + Street Vendor, 28, Urban, Rs. 1,20,000) | Multi-category + multi-occupation | `PM-SYM`, `PM SVANidhi` | **`Eligible`** on both once `EPFO/ESIC/NPS=No`, `ULB limits=Yes`, `CoV/LoR=Yes`. |
| **3. Prakash Demo** (Senior 74, Tax-Payer, Rs. 9,00,000) | Senior Citizen | `PM-KISAN`, `Vay Vandana (70+)` | `PM-KISAN`: **`Not Eligible`** (tax payer — Gemini refuses to override even when prompted!). `Vay Vandana`: **`Eligible`** (no income cap for 70+). |
| **4. Conflict Demo** (Age 16 + `Senior Citizens` + BPL flag mismatch) | Built-in persona on `/schemes` | `IGNOAPS` | Flags 3+ conflicts; marks affected rules **`UNKNOWN`** (`More Information Required`), never silent `PASS` or `FAIL`. |

**Suggested live flow:**
1. `/profile` — Save **Ramesh Demo** (switch language EN → मराठी → हिन्दी).
2. `/schemes` — Click `Check Matching Schemes` → answer follow-ups → click `STARK Blueprint`.
3. `/stark` — Show all 5 tabs, enter a mismatched holder name in the Consistency Checker, ask STARK AI in Marathi/Hindi, test the Safe Upload Validator.
4. `/readiness` — Show `Prioritized Action Queue`, `Verified Deadlines (14)`, `Read Aloud`, download `.md` / Print PDF, then demonstrate `CSC / Family Assisted Mode` token creation → restricted read → `Revoke Consent Now`.

---

## Known Scope & Honest Limitations

- **Scheme data:** 14 Central schemes summarized from `myscheme.gov.in` and official `.gov.in` portals on `2026-12-28` (`reference_verified`, not live govt API sync). State-level schemes & seasonal fixed cutoffs are not yet loaded.
- **No OCR / DigiLocker:** Upload validator checks format/magic-bytes/size/hash only (`ocr_performed: false`, `external_verification_performed: false`, `file_stored: false`).
- **Voice Assistance:** Uses browser-native Web Speech API (`en-IN`, `mr-IN`, `hi-IN`); Marathi/Hindi TTS quality depends on OS/browser voice packs.
- **Citizen Auth:** Full user-account authentication/login (JWT/OAuth) is not yet implemented; CSC/Family Assisted Mode uses consent-gated, SHA-256-hashed, time-boxed, revocable tokens.
- **Synthetic data only:** Never enter real Aadhaar, PAN, or bank account numbers.
