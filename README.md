# CodeHiring — Campus Placement Preparation Platform

> AI-powered placement prep platform for Indian engineering students. Practice aptitude, coding, and communication. Simulate real company assessments with live exam patterns.

**Live:** [codehiring.vercel.app](https://codehiring.vercel.app)

---

## What It Does

CodeHiring helps students prepare for campus placement tests with:

- **Company Assessments** — Simulate real exams for 189+ companies (TCS, Infosys, Amazon, Goldman Sachs, etc.) with accurate section counts, timings, and topics fetched via RAG from the web
- **Static Question Banks** — 2,303 quantitative + 2,000 logical + 901 verbal + 985 coding problems, served instantly with no AI cost
- **DSA Practice** — Full Monaco code editor with test cases, 10 languages, run/submit against a Docker executor
- **Analytics Dashboard** — Monthly progress charts, topic strength from assessment scores, difficulty breakdown by platform, next milestones
- **Semantic Search** — MongoDB Atlas Vector Search on company exam patterns; cosine similarity retrieval for section topics
- **PYQ Pipeline** — Admin-approved Previous Year Questions seeded into vector store for RAG context
- **AI Smart Resume** — Resume analysis and scoring
- **Voice Coach** — AI-powered spoken English practice
- **Leaderboard** — Global and college-level rankings by assessment score

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) + TypeScript |
| UI | Tailwind CSS + shadcn/ui + Radix UI |
| Database | MongoDB Atlas |
| Vector Search | MongoDB Atlas Vector Search (256-dim hash embeddings) |
| AI / LLM | Groq `qwen/qwen3.8-27b` (free), OpenAI `gpt-4o-mini` (fallback) |
| Code Execution | Custom Docker executor on Render.com |
| Auth | Custom JWT sessions + Google OAuth + OTP via Gmail SMTP |
| Deployment | Vercel (frontend + API) |

---

## Project Structure

```
app/
  api/
    student/          — Assessment generation, analytics, code execution, etc.
    admin/            — PYQ management, pattern seeding, blog generation
    auth/             — Login, signup, OTP, Google OAuth
  student/            — Dashboard, prep, analytics, problems, resume, AI chat
  admin/              — Admin panel

lib/
  question-gen/       — CodeHiring QGen pipeline (retriever, prompt-builder, LLM, validator, cache)
  rag/                — Vector store, embeddings, company pattern search, web context
  all-coding-problems.ts  — Unified coding bank (985 problems, all companies)
  quantitative-reasoning.ts  — 2,303 aptitude MCQs
  logical-reasoning-bank.ts  — 2,000 logical reasoning MCQs
  communication-bank.ts      — 901 verbal MCQs
  companies-data.ts          — 189 company definitions
  company-pattern.ts         — Accurate exam patterns for all companies

components/
  student/            — All student-facing UI components
  dashboard/          — Sidebar, header, navigation

scripts/
  seed-pattern-embeddings.mjs  — Seed all company patterns into vector store
  seed-pyq-embeddings.mjs      — Seed PYQs into vector store
  setup-indexes.mjs            — Create MongoDB indexes
  build-coding-bank.mjs        — Regenerate unified coding bank
```

---

## Assessment Generation — Zero AI for MCQs

| Section | Source | Questions |
|---------|--------|-----------|
| Quantitative | Static bank | 2,303 |
| Logical Reasoning | Static bank | 2,000 |
| Verbal | Static bank | 901 |
| Coding (Basic/Advanced) | Static coding bank | 985 |

Questions are served instantly from pre-built banks — no API calls, no latency, no cost. Each company gets its exact section format (e.g. TCS NQT: 20Q Numerical + 30Q Reasoning + 3 Coding problems in 190 min).

---

## Company Assessment System

- **189 companies** with accurate exam patterns (sections, counts, times, topics, notes)
- Live pattern fetch via Google Search + AI extraction, cached in MongoDB (7 days)
- Semantic search on `pattern_embeddings` collection using cosine similarity
- **85% threshold = Shortlisted** — company cards show green "Cleared" badge
- Assessment history saved per student, leaderboard with percentile ranking

---

## Local Development

```bash
# Install
npm install

# Environment variables
cp .env.example .env
# Fill in: MONGODB_URI, GROQ_API_KEY, GMAIL_USER, GMAIL_APP_PASSWORD

# Run
npm run dev

# Seed MongoDB indexes (first time)
node scripts/setup-indexes.mjs

# Seed company patterns into vector store
node scripts/seed-pattern-embeddings.mjs
```

**Required env vars:**
```
MONGODB_URI=mongodb+srv://...
GROQ_API_KEY=gsk_...
NEXTAUTH_SECRET=your-secret
GMAIL_USER=your@gmail.com
GMAIL_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx

# Optional (for better embeddings and question generation):
OPENAI_API_KEY=sk-...
GOOGLE_API_KEY=AIza...
GOOGLE_SEARCH_CX=your-cx-id
EXECUTOR_URL=https://your-executor.onrender.com
EXECUTOR_SECRET=your-secret
```

---

## MongoDB Collections

| Collection | Purpose |
|------------|---------|
| `users` | Student/college/recruiter profiles |
| `sessions` | JWT sessions (7-day TTL, indexed on `token`) |
| `assessment_history` | All assessment attempts with scores |
| `company_patterns` | Cached exam patterns per company (7-day TTL) |
| `pattern_embeddings` | 256-dim vector embeddings for semantic search |
| `pyq_embeddings` | Previous Year Question embeddings |
| `questions_cache` | Generated assessment questions (24h TTL) |
| `drives` | College placement drives |
| `blogs` | AI-generated blog posts |

---

## Code Executor

The coding sections use a self-hosted Docker executor at `code-executor/`:

```bash
# Deploy to Render.com or run locally in WSL2
# See code-executor/README.md
```

Supports Python, JavaScript, TypeScript, Java, C++, C, C#, Go, Kotlin, Swift.

---

## Admin Panel

Access at `/admin` with credentials set in the database. Admin can:
- Approve/reject student-submitted PYQs
- Scrape PYQs from placement sites
- Seed company patterns and RAG data
- View platform analytics

---

## License

Private — All rights reserved.
