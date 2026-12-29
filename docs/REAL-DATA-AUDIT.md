# Real-Data-Only Audit Report

## Scope
Repository-wide scan across **611** source files under `app/`, `frontend/`, `backend/`, and `shared/`, plus inspection of `backend/scripts/` (**28** scripts).

## Synthetic Data Sources Identified & Removed
| File | Issue Found | Fix Applied |
| --- | --- | --- |
| `app/api/platforms/search/route.ts` | Contained `getMockPlatforms()` fallback returning mock platform entries with `"Using mock results - search API not configured"` | Removed `getMockPlatforms()` entirely; returns `available: false`, `platforms: []`, HTTP `503` when `BRAVE_SEARCH_API_KEY` is missing or `502` on upstream failure |
| `app/api/stats/route.ts` | Returned hardcoded `0` counts when MongoDB was unavailable or errored (conflating unavailable DB with zero users) | Returns `available: false` and `null` values with HTTP `503` when DB is unavailable; returns `available: true` with real aggregates when connected |
| `app/api/public/stats/route.ts` | Same unavailable-vs-zero issue (`students: 0`, `companies: 0` on DB outage) | Returns `available: false` and `null` values with HTTP `503` when DB is unavailable |
| `app/api/student/ai-insights/route.ts` | Defaulted missing AI readiness score with `Number(...) || 50` | Replaced with `null` unless a finite `0–100` score is produced; added explicit `aiGenerated: true` flag |
| `app/api/student/smart-resume/generate/route.ts` | Prompt included hardcoded example `"Solved 500+ problems on LeetCode with Knight badge"` and `"atsScore: <number 60-95>"` | Replaced with strict evidence-only instructions returning `[]` or `null` when insufficient data exists |
| `app/api/student/resume-ai/route.ts` | Prompt example contained fabricated `"10,000+ daily requests"` metric | Replaced with truth-preserving rewrite instruction (never invent metrics) |
| `backend/scripts/seed-colleges.ts` | Manual directory seed script set `status: "verified"` without admin review | Changed to `status: "pending_verification"` so no directory record bypasses verification |
| `frontend/components/ui/sidebar.tsx` | Used `Math.random()` for skeleton width | Replaced with deterministic width `"70%"` |

## Preserved Legitimate Content (Not Synthetic Business Data)
- Educational question banks (`quantitative-reasoning.ts`, `company-question-bank.ts`, `all-coding-problems.ts`, `assessment-coding-bank.ts`) and coding challenge randomization (`Math.random()` Fisher-Yates shuffles for question ordering).
- Exponential retry jitter (`backend/lib/api-security-policy.ts`).
- Canvas visual background particle effects (`frontend/components/signup-background.tsx`).
- Landing page testimonials section **renders strictly when DB `siteConfig.testimonials.length > 0`** (defaults to `[]` — hidden automatically when empty).
- Form input placeholders (e.g., `"e.g., ₹8–12 LPA or ₹40,000/month"`).
- Achievement badge threshold checks (`lcSolved >= 500`, `ghContribs >= 500` — computed only from real synced counts).
- Isolated test fixtures (`tests/helpers/test-harness.mjs`) — strictly isolated inside `tests/` and never imported by production code.

## Safe Database Cleanup Procedure
Run the read-only dry-run audit script (never deletes automatically):
```bash
MIGRATION_MONGODB_URI="<uri>" node backend/scripts/audit-synthetic-data.mjs
```
Review collection counts and explicitly flagged records (`isDemo`, `isMock`, `isSample`, `synthetic: true`), take a verified MongoDB Atlas backup, and obtain explicit owner approval before deleting any database record.

## Landing Page Sample-Data Sections Removed (Post-`881a50f`)
All **5** visible sample-data sections on the public landing page were completely removed and replaced with real workflow visuals:
1. **Hero sample student dashboard** (`frontend/components/landing/landing-page.tsx`): Removed `742/1000`, `442 solved`, `1654 CF rating`, `89 repos`, `78% PLACEMENT READY`, `92% PROFILE COMPLETE`, `3 NEW JOB MATCHES DETECTED`, and `"Sample data"` badge. Replaced with a clean 5-item **Verified Hiring Workflow** architecture visual (zero fabricated numbers).
2. **`ProductShowcase` — "See CodeHiring in Action"** (`frontend/components/landing/product-showcase.tsx`): Completely replaced all 4 sample-data demo screens (`LeetCode 442`, `738 -> 742`, `Sample College · 2021–2025`, `Candidate A/B/C`, `University 1/2/3`, `97%/91%/86% match`, `Sample Company`, `Tomorrow · 10:00 AM · Google Meet`, `CodeHiring Score: 742`) with a connected interactive **5-step workflow** (Connect Coding Platforms → Build a Verified Profile → College Placement Insights → Recruiter Discovery → Interviews and Hiring) using supported platform icons and process diagrams only.
3. **Live Platform Stats** (`frontend/components/landing/landing-page.tsx`, `app/api/landing/route.ts`): Removed artificial `+` suffix from `formatNum()`, added `confirmedPlacements` count from `placement_outcomes`, distinguished unavailable DB (`statsAvailable: false`, `null` values) from verified zero, and **hid the entire Live Platform Stats section** until verified DB records exist.
4. **Loading shimmer cleanup** (`frontend/components/landing/landing-page.tsx`): Removed loading shimmer placeholder for `"Trusted by Students from"` so nothing implies nonexistent partnerships while loading.
5. **Student Analytics dead strings** (`frontend/components/student/analytics-dashboard.tsx`): Removed dead `"Sample dataset"` and `"Disabled during demo preview"` strings.

## Automated Regression Guard
Added [`scripts/audit-real-data.mjs`](../scripts/audit-real-data.mjs) (`npm run audit:real-data`) and wired it into [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) so CI fails automatically if sample-data badges, fictional candidates/colleges/companies, hardcoded hero scores, or mock API fallbacks reappear in `app/` or `frontend/`.

## Validation Status
- Verified offline by `npm run audit:real-data`, `tests/real-data-integrity.test.mjs`, all existing security/unit/integration suites, ESLint (`0` errors), TypeScript (`EXIT 0`), API policy coverage (`246/246`), and `next build`.
- **Remaining unverified areas:** Live browser screenshot verification against the deployed production URL after push, live execution against a freshly provisioned empty MongoDB Atlas staging database, and live external coding platform syncs (LeetCode, GitHub, Codeforces, CodeChef, AtCoder).
