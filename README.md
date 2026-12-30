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
│       │   ├── scheme_catalog/     # 14 central + 10 Maharashtra schemes, with sources; manage.py updates them
│       │   ├── eligibility_engine/ # Deterministic Python PASS / FAIL / UNKNOWN evaluator
│       │   ├── document_validation/# Dynamic checklist, dependency DAG, consistency & upload validator
│       │   ├── stark_ai/           # STARK AI (5 capabilities + live google-genai Gemini wrapper)
│       │   └── readiness/          # Readiness score, error prevention, deadlines & MD/JSON exports
│       ├── repositories/           # base, memory_adapter (offline), postgres_db, postgres_adapter, assisted_adapter
│       ├── schemas/                # Strict Pydantic v2 models (extra="forbid" + XSS checks)
│       ├── services/               # Localization (EN/MR/HI) & profile readiness scoring
│       └── tests/                  # Offline suites + PostgreSQL integration tests
└── front-end/                      # Next.js 15, React 19, TypeScript, Tailwind CSS v4
    ├── .env.example
    └── src/
        ├── app/                    # /, /profile, /schemes, /stark, /readiness, /csc
        ├── components/             # SchemeBrowser, EligibilityCheck, ProfileFormSteps, StarkWorkspace, Checklist, ChatWidget
        ├── lib/                    # api.ts, profiles.ts (saved tokens), speech.ts, profileForm.ts, i18n/
        └── types/                  # TypeScript models matching backend schemas
```

---


## STARK conversation and application plan

### Processing status

[StarkAIProcessingManager](front-end/src/lib/starkProcessing.ts) owns request IDs, timers,
and the twelve states. [useStarkAIState](front-end/src/lib/useStarkAIState.ts)
gives each surface an isolated instance. [StarkAILoader](front-end/src/components/StarkAILoader.tsx)
shows the current stage, the stages this request has already reported, measured waiting
time and an indeterminate bar. It never shows a percentage or upcoming stages, because the
backend reports neither. Reduced-motion preferences stop the animation.

| State | Trigger / scope |
|---|---|
| Searching Available Schemes | Catalogue request in the scheme browser |
| Understanding Citizen Information | An interview turn that carries the citizen's answer |
| Comparing Eligibility Criteria (matching) | Interview recommendation request to the existing deterministic eligibility API |
| Comparing Eligibility Criteria (check) | Eligibility-check request; copy explicitly distinguishes it from government approval |
| Fetching Official Information | Reserved; never emitted because the app has no live official lookup |
| Reviewing Document Requirements | Existing document detail comparison / file-check operation; no OCR or identity-verification claim |
| Preparing Recommendations | Application-blueprint request |
| Processing Your Request | Chat, interview start and AI-explanation requests with no exposed internal progress |
| Processing Is Taking Longer | Still pending after 12 seconds; never infers a backend stage |
| Response Received | Successful chat HTTP response headers received, before reading its body |
| Finalizing Results | Chat response body parsed successfully |
| Request Completed | Valid response accepted by the requesting component; hides after 1.4 seconds |

The synchronous backend does **not** stream LLM, profile-analysis or database substeps.
These are intentionally not simulated. Fast transport stages may pass without a visible
frame; no artificial delays make requests slower. Errors, explicit stops and timeouts
clear loading without celebrating. Existing 45-second AI / 20-second other API timeouts
remain. Closing the floating chat leaves its request running; reopening retains its
history. Restart is disabled during an interview request. A newer request or an unmount
invalidates earlier UI updates and clears its timers.

Run `npm --prefix front-end test` for request-lifecycle tests covering
all twelve states, slow responses, stale events, retries, cancellation, malformed
responses and timeouts. Existing matching rules, backend APIs, profile storage and
conversation persistence are unchanged.

- `POST /stark/chat` with an `interview` object runs the interview: one question at a time, chosen by Python from what the scheme rules still need. Gemini only turns free text into facts, which are validated. Tapped answers use no AI. The server stores nothing.
- `/eligibility/evaluate`, `/stark/blueprint`, `/readiness/*` and `/documents/*` accept `facts` in place of a saved profile. Unanswered facts count as "not known", never as a guess.
- The rule engine alone sets PASS, FAIL and UNKNOWN. A PASS based on the citizen's word is marked `NEEDS_VERIFICATION`. Relevance only orders the list.
- `application_blueprint` in the blueprint response holds the full plan. Export it with `/readiness/export?format=blueprint`.

### Printed documents

The application plan, checklist and application guide share
[OfficialDocument.tsx](front-end/src/components/OfficialDocument.tsx): header, applicant
table, eligibility report, documents table, procedure, contact and footer. Print or save as
PDF from the browser; the layout is A4 and readable in black and white. Running headers and
page numbers need a browser with CSS page margin boxes (tested in Chrome).
These are preparation papers. Never add seals, emblems, signatures, certificate numbers or
wording that suggests government approval.

### Updating schemes

Run from `back-end`:

```bash
.venv/bin/python -m app.modules.scheme_catalog.manage validate
.venv/bin/python -m app.modules.scheme_catalog.manage add new-scheme.json
.venv/bin/python -m app.modules.scheme_catalog.manage update changed-scheme.json          # shows the changes
.venv/bin/python -m app.modules.scheme_catalog.manage update changed-scheme.json --apply  # saves them
```

Only official `https` government links are accepted. Restart the backend to load changes into PostgreSQL.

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

Use Python **3.12 or 3.13** and Node.js **20.9 or newer**. Run the following commands from the project root. Virtual environments, installed npm packages, and Next.js build caches are platform-specific: recreate them when moving between Windows and macOS. Keep the committed frontend lockfile.

### macOS setup

```sh
# Only needed if the copied project is read-only:
chmod -R u+rwX .

# Install Git, Python and Node if they are not already available:
brew install git python@3.12 node

# If these were copied from Windows, remove only generated dependencies/cache:
rm -rf back-end/.venv front-end/node_modules front-end/.next
python3.12 -m venv back-end/.venv
back-end/.venv/bin/python -m pip install -r back-end/requirements.txt
npm --prefix front-end ci

# Create a config only if one does not already exist; never overwrite secrets:
test -f back-end/.env || cp back-end/.env.example back-end/.env
```

### Windows setup (PowerShell)

Install Python 3.12 (or use `py -3.13` below) and Node.js first.

```powershell
# If copied from another operating system, remove generated dependencies/cache:
Remove-Item -Recurse -Force back-end/.venv, front-end/node_modules, front-end/.next -ErrorAction SilentlyContinue
py -3.12 -m venv back-end/.venv
& back-end/.venv/Scripts/python.exe -m pip install -r back-end/requirements.txt
npm --prefix front-end ci
if (!(Test-Path back-end/.env)) { Copy-Item back-end/.env.example back-end/.env }
```

Edit `back-end/.env` locally: set `DATABASE_BACKEND=postgresql` and use Render's **External Database URL** for `DATABASE_URL` when running on your computer. Keep `GEMINI_API_KEY` in this backend file only. Do not put secrets in `NEXT_PUBLIC_*` variables. The optional frontend API URL defaults to `http://127.0.0.1:8000/api/v1`.

### Start both servers (macOS and Windows)

```sh
npm run dev
```

Open **http://127.0.0.1:3000**. The API runs at **http://127.0.0.1:8000**. The launcher checks that both ports are free, starts both servers with reload support, and stops both on Ctrl+C or if either server fails. It does not change the configured database backend. No root-level npm install is needed.

### Frontend production build

```sh
npm run typecheck
npm run build
npm --prefix front-end run start
```

Run the backend separately without `--reload` for a production deployment. The combined launcher is for local development.

---

## PostgreSQL Setup (Render `public` Schema)

Tables created idempotently (`CREATE TABLE IF NOT EXISTS`, zero `DROP TABLE`/`TRUNCATE`):
`citizen_categories` (7), `occupations` (21), `document_types` (12), `schemes` (24), `citizen_profiles`, `profile_categories`, `profile_occupations`, `profile_documents`, `eligibility_evaluations`, and `assisted_sessions` (stores SHA-256 token hashes only).

The app creates missing tables and refreshes the scheme catalogue at startup. If the database is unreachable, the API reports it and retries every 30 seconds. It never falls back to memory.

---

## API Overview (`/api/v1`)

- **Health & Metadata:** `GET /health`, `GET /metadata`, `GET /modules/status`
- **Citizen Profiles:** `POST /profiles/validate`, `POST /profiles` (returns `owner_token` once), `GET|PUT|DELETE /profiles/{id}`
- **Scheme Discovery & Eligibility:** `GET /schemes` (`?q=&category=&occupation=&jurisdiction=&level=central|state&state=`), `GET /schemes/{id}`, `POST /eligibility/evaluate`
- **Document Intelligence:** `POST /documents/analyze`, `POST /documents/validate-upload` (memory-only PDF/JPG/PNG magic-byte & SHA-256 check; no disk write, no OCR)
- **STARK AI:** `GET /stark/status`, `POST /stark/blueprint`, `POST /stark/generate`, `POST /stark/chat` (EN/MR/HI via `google-genai`; never overrides Python eligibility)
- **Readiness & Deadlines:** `POST /readiness/report`, `POST /readiness/export?format=markdown|json`, `GET /deadlines`
- **CSC / Family Assisted Mode:** `POST /assisted/sessions`, `GET /assisted/sessions/{id}`, `POST /assisted/sessions/{id}/revoke`, `GET /assisted/sessions/{id}/readiness` (requires `X-Assisted-Token` header)

Every request that uses a saved profile needs its `X-Profile-Token` header. The server stores only a SHA-256 hash of the token. The token proves that a browser created the profile. It is **not** identity verification, and a lost token cannot be recovered.

Limits per IP address per minute: 12 AI requests, 10 new profiles, 10 new helper sessions, 20 file checks. The counters live in one process, so use a shared limiter or proxy when running several.

---

## Running Tests

### Backend (offline)
```sh
cd back-end
DATABASE_BACKEND=unconfigured DATABASE_URL= GEMINI_API_KEY= .venv/bin/python -m unittest \
  app.tests.test_phase1 app.tests.test_phase2 app.tests.test_phase3 app.tests.test_phase4 \
  app.tests.test_phase5_e2e app.tests.test_reliability app.tests.test_security app.tests.test_chat app.tests.test_interview
```

### Backend (PostgreSQL)
Writes and removes its own test rows, so point `DATABASE_URL` at a test database.
```sh
RUN_DB_TESTS=1 DATABASE_BACKEND=postgresql DATABASE_URL=postgresql://... .venv/bin/python -m unittest app.tests.test_postgres_integration
```

### Frontend Typecheck & Build
```powershell
cd front-end
npm run typecheck
npm run build
```

---

## Known Scope & Honest Limitations

- **Scheme data:** 14 central schemes and 10 Maharashtra schemes, reviewed from public pages, not a live government feed. Schemes marked `needs_confirmation` carry a note saying what to check. Other states have no state schemes yet.
- **Documents:** files are checked for type, size and duplicates only. They are not read, stored or verified.
- **Voice:** uses the browser's speech features. Voice input works in Chrome and Edge, and the browser may send audio to its own speech service. Hindi and Marathi replies need a matching voice on the device.
- **Applying:** `/apply` gathers eligibility, documents, steps, portal link and helpline in one guide. The citizen still submits on the official portal, because SEVA SATHI has no connection to government application systems.
- **Photos:** `front-end/public/people` holds Creative Commons photos from Wikimedia Commons. Keep the `/credits` page: the licences require it. Add new photos in `src/lib/photos.ts` with 480px and 960px files.
- **Film:** the homepage film's CC BY-SA 3.0 credit is in the site footer. Keep it there.
- **Accounts:** there is no login. A profile opens only in the browser that created it.
- **Privacy:** never enter Aadhaar, PAN, bank or OTP numbers. STARK sends questions, and the scheme results needed to answer them, to Google Gemini.

## Citizen profile management update — 30 December 2026

The existing profile architecture now provides six onboarding sections followed by a review step. The desktop sidebar becomes horizontally scrollable navigation on mobile. Citizens can revisit sections, review their answers, edit saved profiles, download their information, and confirm deletion. New interface copy is available in English, Hindi and Marathi.

Contact information, gender, residential address, education, employment status, household structure and income source are optional extensions of the existing profile. Student course questions and occupation-specific document readiness controls are conditional. Sensitive category/disability inputs are behind explicit consent; withdrawing sensitive consent removes disability category/family answers and caste/disability document declarations on save. No document contents, Aadhaar numbers, account credentials or OTPs are collected by onboarding. The dashboard uses initials and explicitly disclaims government identity verification or eligibility approval.

Draft autosave is opt-in and uses this tab's sessionStorage. It resumes after reload or navigation in the same tab and is cleared after successful submission or discard. Closing the tab loses the draft. It is not a durable server-side or cross-device draft system. Browser storage failure is reported instead of claiming a successful save.

Completion measures basic profile information rather than sensitive categories or document possession. Dashboard section buttons open the corresponding form step. Optional scheme information does not reduce completion. Document readiness remains a separate assessment.

### Database and API changes

[The existing startup schema migration](back-end/app/repositories/postgres_db.py) adds `citizen_profiles.details JSONB NOT NULL DEFAULT '{}'` using `ADD COLUMN IF NOT EXISTS`. Existing rows default to no STARK or sensitive-data consent. [The PostgreSQL adapter](back-end/app/repositories/postgres_adapter.py) reads and writes these details alongside existing profile fields and relationships; no parallel citizen model or duplicate profile table was introduced.

| API | Behavior |
| --- | --- |
| `GET /api/v1/profiles/{id}/export` | Owner-token-protected profile export, excluding ownership credentials. |
| `GET /api/v1/profiles/{id}/stark-context` | Owner-token- and consent-protected eligibility facts; excludes name, contact details, residential address and date of birth. |
| Existing profile POST/PUT | Validates optional details, stores consent preferences, removes sensitive answers without consent. |
| Existing STARK chat | Accepts an optional profile ID only for scheme interviews; checks ownership and current consent for every linked request. |
| Existing STARK blueprint/generate | Requires STARK consent when referencing a saved profile. |
| Existing DELETE | Preserves profile-related PostgreSQL deletion behavior; browser cleanup also removes the linked interview and edit draft. |

The existing rule-based interview, scheme catalog, missing-information questions, source references and application guidance are reused. Unknown tax/disability information is not supplied as a negative fact in the new STARK context. The server does not attach saved profiles to general chat. Consent withdrawal blocks subsequent linked requests and clears the linked interview in the current browser tab; it cannot retract information already sent to a model provider.

### Files changed for this update

- Onboarding and dashboard: [ProfileFormSteps](front-end/src/components/ProfileFormSteps.tsx), [ProfileWizard](front-end/src/components/ProfileWizard.tsx), [SavedProfileView](front-end/src/components/SavedProfileView.tsx), new [ProfileSummary](front-end/src/components/ProfileSummary.tsx).
- Frontend contracts, transport and copy: [profileForm](front-end/src/lib/profileForm.ts), [profile types](front-end/src/types/profile.ts), [onboardingCopy](front-end/src/lib/onboardingCopy.ts), [api](front-end/src/lib/api.ts), [profiles](front-end/src/lib/profiles.ts), [StarkInterview](front-end/src/components/StarkInterview.tsx).
- Backend: [profile schemas](back-end/app/schemas/profile.py), [chat schemas](back-end/app/schemas/chat.py), [profile routes](back-end/app/api/routes_profiles.py), [STARK routes](back-end/app/api/routes_stark.py), [profile service](back-end/app/services/profile_service.py), [PostgreSQL adapter](back-end/app/repositories/postgres_adapter.py), [schema migrations](back-end/app/repositories/postgres_db.py).
- Tests: new [profile management regressions](back-end/app/tests/test_profile_management.py), new [frontend profile tests](front-end/tests/profile-form.test.mjs), and [existing citizen journey](back-end/app/tests/test_phase5_e2e.py) updated to explicitly grant STARK consent.

### Verification and remaining scope

- TypeScript check passed; no editor diagnostics in changed components.
- Production Next.js build passed. Final section-navigation changes subsequently passed TypeScript and frontend tests.
- Frontend: 14 tests passed.
- Backend: 90 tests run, 85 passed, 5 live PostgreSQL integration tests skipped by their environment gate.
- Browser checks against the configured PostgreSQL instance: synthetic profile creation, edit persistence, export HTTP 200, consent withdrawal and deletion HTTP 200. The synthetic record was deleted afterward.
- Browser checks also covered draft recovery after reload, student course visibility, Hindi/Marathi switching and 390px mobile layout without horizontal overflow.
- A SQL parameter mismatch discovered during live browser testing was fixed and covered by a new adapter-binding regression test.

This is a functional profile upgrade, not a completed production identity/account platform. The original browser-held owner-token authentication remains; there is no verified-login, account recovery or session-token rotation system added here. Hosting HTTPS, encrypted database disks/backups and access to deployment secrets remain deployment responsibilities and were not audited. No new administrative interface or administrative audit-log system was added. Existing upload validation was not changed; profile-photo upload is not implemented. State choices use existing metadata; district, taluka and village remain text inputs because no maintained authoritative dependent-location dataset is bundled. New location choices clear dependent text fields. Durable drafts, a verified location dataset, secure photograph storage and production account/session hardening remain follow-up work.
