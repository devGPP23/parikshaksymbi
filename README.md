# Parikshak AI

**Teaching intelligence for better classrooms.**

Parikshak AI evaluates a classroom recording across video behaviour, audio delivery and content coverage, then turns the result into a practical coaching report for the teacher.

React + Vite frontend, optional Google Gemini AI, and a self-hosted **Node/Express + PostgreSQL** auth/data API running in Docker.

---

## Highlights

- **Video behaviour analysis** — gaze, expression, posture, movement and board work using MediaPipe.
- **Audio signal check** — waveform, speech/silence ratio, pause inventory, pace, noise cues and local coaching suggestions.
- **Content and syllabus check** — optional PDF or pasted reference used to spot covered and missing topics.
- **Coaching reports** — scores, timelines and concrete next steps instead of a bare rating.
- **Instructor insights** — student reviews and saved AI report history per instructor.
- **Evidence-grounded coach** — RAG over the lecture transcript, hybrid retrieval, LangGraph verification and rubric-linked citations.
- **Unified lesson workspace** — transcript, audio timeline, visual events, evidence pins and coaching in one place.
- **Coaching goals + follow-up** — set one weekly goal, then compare the same dimension on the next lesson.
- **Feynman teach-back drill** — explain a concept simply and get a local clarity check with follow-up questions.
- **Voice coach** — Sarvam Indian-English speech plus Gemini feedback scores a spoken reflection on specificity, timing and student action.
- **No punitive emotion scoring** — expression is private practice only, never a penalty or formal evaluation.
- **Analytics dashboard** — evaluation activity, rating distribution, top instructors and recent reports.
- **Full report detail** — print/PDF, JSON export, copy link and report deletion.
- **Review management** — users can delete their own reviews; admins can remove any review.
- **Instructor management** — admins can add, edit and delete instructor profiles.
- **Private practice studio** — webcam-based gaze and movement practice with no saved or punitive emotion scores.
- **JWT auth in PostgreSQL** — httpOnly cookie sessions, bcrypt password hashing.
- **Light and dark themes** — light is the default; dark mode is one click away.
- **Demo fallback** — if the API is not configured, the app uses local demo data.

---

## Deploying to Production (Recommended: Neon + Render)

Parikshak AI ships with a **single-container full-stack `Dockerfile`** that builds the React frontend and serves both the UI and the Express `/api` from the same origin (eliminating CORS and cross-site cookie issues).

### 1. Create a free PostgreSQL + `pgvector` database
- **Neon** (recommended free tier — `pgvector` enabled out of the box) or **Supabase**.
- Copy your PostgreSQL connection string (`DATABASE_URL`).

### 2. Deploy on Render (1-click Blueprint via `render.yaml`)
1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint** and select this repository (`render.yaml` is detected automatically).
3. Fill in the prompted environment variables:
   - `DATABASE_URL` — your Neon/Supabase connection string
   - `GEMINI_API_KEY` — server-side Google Gemini key (kept strictly off the browser)
   - `SARVAM_API_KEY` — optional Sarvam AI key for Indian-English Voice Coach TTS/STT
   - `ADMIN_EMAIL` & `ADMIN_PASSWORD` — your production admin account credentials
   - `SEED_DEMO_DATA` — `true` for a portfolio/showcase with sample data, or `false` for clean production

### Alternative: Self-hosted Docker Compose (VPS)
```bash
docker compose -f docker-compose.prod.yml up -d --build
```

### Alternative: Split Vercel (Frontend) + Render/Railway (API)
- Deploy the root repo to Vercel (`vercel.json` handles SPA rewrites) with `VITE_API_URL=https://<your-api>/api`.
- On the backend, set `CORS_ORIGIN=https://<your-app>.vercel.app`, `COOKIE_SECURE=true`, and `COOKIE_SAME_SITE=none`.

---

## Quick start (Local dev: PostgreSQL + API + frontend)

1. Start Docker Desktop.
2. Start the database and auth API:

```bash
docker compose up -d --build
```

3. Install frontend dependencies and start Vite:

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5173**.

The frontend uses `VITE_API_URL=/api`, and Vite proxies `/api` to `http://127.0.0.1:4000`.

### Seeded login accounts

| Role | Email | Password |
| --- | --- | --- |
| Student | `demo@parikshak.ai` | `demo123` |
| Teacher | `teacher@parikshak.ai` | `teacher123` |
| Admin | `admin@parikshak.ai` | `admin123` |

Teachers, reviews and a sample evaluation report are seeded automatically on first API start.

### Useful commands

```bash
docker compose ps                  # container status
docker compose logs -f api         # API logs
docker compose down                # stop containers
docker compose up -d --build api   # rebuild API after server changes

npm run build                      # frontend production build
npm run lint                       # eslint
npm run stack:up                   # same as docker compose up -d --build
npm run stack:down                 # stop the stack
```

---

## Where is the database?

- Docker container: `parikshak-db`
- Image: `postgres:16-alpine`
- Host port: **5436** → container port `5432`
- Database / user / password (dev): `parikshak` / `parikshak` / `parikshak_dev_password`
- Docker volume: `parikshak_parikshak_pgdata`
- Data directory inside the container: `/var/lib/postgresql/data`

Connect with psql:

```bash
docker compose exec db psql -U parikshak -d parikshak
```

Or from a database GUI such as pgAdmin/DBeaver:

```text
Host: 127.0.0.1
Port: 5436
Database: parikshak
User: parikshak
Password: parikshak_dev_password
```

Tables created automatically: `users`, `teachers`, `reviews`, `reports`.

> Host port 5436 is used because 5432 is occupied by a local PostgreSQL installation and 5433 by another project on this machine.

---

## Evidence-grounded coach (RAG + LangGraph)

The coach turns a lecture transcript and video/audio events into a rubric-aligned report where **every claim is linked to a timestamped evidence quote**.

Pipeline:

1. **Discourse-aware chunking** — sentence/turn groups with approximate timestamps and one-sentence overlap.
2. **Hybrid retrieval** — PostgreSQL `pgvector` dense search + BM25 full-text search, fused with reciprocal rank fusion.
3. **MMR-lite reranking** — reduces duplicate transcript chunks and keeps context diverse.
4. **LangGraph agent** — `plan → retrieve → assess → verify → retry (conditional) → coach → finalize`.
5. **Citation verifier** — drops unsupported claims, computes citation precision and evidence coverage.
6. **Human-review UI** — confidence, coverage, verified/unverified evidence, timestamped quotes, LangGraph trace and disclaimer.

If `GEMINI_API_KEY` is set, the assessment uses Gemini. Without it, a deterministic rule-based baseline still runs the full retrieval/verification pipeline so the feature is testable offline.

### Run the retrieval evaluation

```bash
cd server
npm run eval:rag
```

The small benchmark uses manually labelled classroom transcripts (`server/eval/rag-eval.json`). Latest measured results on this machine:

| Metric | Value |
| --- | --- |
| Cases / dimension queries | 5 / 27 |
| Recall@5 | 1.00 |
| MRR | 0.963 |
| Evidence coverage | 1.00 |
| Citation precision | 1.00 |
| Avg retrieval latency | 5.73 ms |
| Embedding mode | local hashed 768-d fallback |

These numbers are from a small synthetic benchmark, not a claim of classroom-wide validity. Add a Gemini key and more labelled cases for a realistic evaluation.

Coaching loop:

- The Lesson Workspace shows the transcript/event timeline and evidence pins.
- The teacher sets **one** weekly goal from the coaching actions.
- A later recording for the same instructor compares the same rubric dimension against the baseline.
- Goals are stored in `coaching_goals` and can be marked complete.
- The Feynman-style “Explain it simply” drill gives a local clarity score, jargon hints and follow-up questions.

API:

- `GET /api/ai/status`
- `POST /api/ai/coach` with `{ reportId }`
- `GET /api/ai/workspace/:reportId` — transcript chunks, previous report and active goals
- `GET /api/ai/runs/:runId`
- `GET /api/ai/eval/latest`
- `GET /api/goals?teacherId=...`
- `POST /api/goals`
- `PATCH /api/goals/:id`

## Authentication: which API is needed?

No third-party auth API is required. This project uses a **self-hosted auth API**:

- `POST /api/auth/register` — create user, hash password with bcrypt, set JWT cookie
- `POST /api/auth/login` — verify password, set JWT cookie
- `POST /api/auth/logout` — clear the cookie
- `GET /api/auth/me` — return the current session user
- `POST /api/auth/change-password` — change password after verifying the current one

Data endpoints:

- `GET /api/stats` — dashboard counts, rating distribution, activity trend and recent reports
- `GET /api/me/reports` — reports created by the signed-in user
- `GET /api/teachers`
- `POST /api/teachers` (admin only)
- `PATCH/DELETE /api/teachers/:id` (admin only)
- `POST /api/teachers/resolve` (find or create by name; any signed-in user)
- `GET/POST /api/teachers/:id/reviews` (POST requires login)
- `DELETE /api/teachers/:id/reviews/:reviewId` (owner or admin)
- `GET/POST /api/teachers/:id/reports` (POST allows guests)
- `GET/DELETE /api/teachers/:id/reports/:reportId` (DELETE for creator or admin)

Security notes:

- Passwords are hashed with **bcrypt**.
- Sessions use a **JWT stored in an httpOnly cookie** (7 days).
- Change `JWT_SECRET` in `docker-compose.yml` before deploying.
- Set `COOKIE_SECURE=true` when serving over HTTPS.

### If you prefer a managed auth service

These are alternatives, not required by the current setup:

| Option | What you get |
| --- | --- |
| **Supabase Auth** | Hosted Postgres + auth API + OAuth |
| **Auth0 / Clerk** | Hosted login, social login, MFA |
| **Firebase Auth** | Google/social login + Firestore |
| **Google OAuth** | Add Google Cloud OAuth Client ID/Secret + callback route |

The current UI hides the Google button in PostgreSQL mode because Google OAuth is not configured. Email/password auth works out of the box.

---

## Environment variables

Frontend (`.env`, already created for this machine):

```env
VITE_API_URL=/api
# Optional Gemini
VITE_EXTERNAL_API_KEY=
VITE_GEMINI_MODEL=gemini-3.1-flash-lite

# Server-side voice layer
SARVAM_API_KEY=
SARVAM_TTS_MODEL=bulbul:v3
SARVAM_TTS_SPEAKER=priya
SARVAM_STT_MODEL=saaras:v4
```

- Leave `VITE_API_URL` empty to force local demo mode.
- `server/.env.example` contains the API's local development values.

API environment (provided by Docker Compose):

```env
PORT=4000
DATABASE_URL=postgres://parikshak:parikshak_dev_password@db:5432/parikshak
JWT_SECRET=change-this-to-a-long-random-secret
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
COOKIE_SECURE=false
```

---

## Demo mode

If `VITE_API_URL` is empty:

- seeded instructors, reviews and reports use `localStorage`;
- video/audio signal analysis runs locally;
- heuristic evaluation reports are generated without Gemini;
- any email with a 6+ character password can sign in.

---

## Gemini / AI

Gemini is optional and separate from auth.

- Without a key, the app generates realistic demo reports locally.
- With `VITE_EXTERNAL_API_KEY` set, transcription and evaluation call `gemini-3.1-flash-lite`.
- With `GEMINI_API_KEY` and `SARVAM_API_KEY` set server-side, the evidence coach and voice coach run fully on Gemini + Sarvam.
- `server.py` is an optional Colab/FastAPI audio-model backend for streaming emotion/noise analysis. It is unrelated to auth. Point `VITE_AUDIO_SERVER_URL` at it if you deploy it.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/login`, `/signup` | Authentication |
| `/dashboard` | Analytics overview and my evaluations |
| `/reports/:teacherId/:reportId` | Full report, print/PDF, JSON export |
| `/textanalysis` or `/upload` | Upload and evaluate a recording |
| `/insights` | Instructor reviews and AI reports |
| `/feedback` | Student feedback portal |
| `/live` | Private webcam practice studio |
| `/audio` | Deep audio analysis |
| `/profile` | Account, role and theme settings |

---

## Tech stack

- React 19 + Vite 7 + Tailwind CSS 4
- React Router 7
- Node.js 22 + Express 4
- PostgreSQL 16 + pgvector (Docker)
- LangChain + LangGraph
- JWT + bcrypt + httpOnly cookies
- Google Gemini (optional)
- MediaPipe Tasks Vision

---

## Project structure

```text
src/                    React frontend
  components/           Pages and shared UI
  context/              Auth/session and theme providers
  lib/                   API client, Firebase config, formatting
  services/              API/demo data layer and Gemini integration
server/                 Express + PostgreSQL auth/data API
  src/index.js          API entry point
  src/db.js             schema + seed data
  src/auth.js           JWT/cookie middleware
  src/routes/           auth, teachers, stats, ai routes
  src/ai/               chunking, embeddings, retrieval, LangGraph agent, verifier
  src/routes/goals.js   Coaching goals API
  scripts/eval-rag.js   Retrieval benchmark runner
  eval/rag-eval.json    Labelled classroom retrieval benchmark
  Dockerfile
docker-compose.yml      Postgres + API containers
server.py               Optional streaming audio-model backend
```

---

## Notes

- Video/audio model inference runs in the browser. Recordings are not uploaded to the auth API.
- In PostgreSQL mode, evaluation reports for a typed instructor are saved only for signed-in users.
- Role navigation is enforced by API permissions; changing the local role selector cannot grant server admin rights.
