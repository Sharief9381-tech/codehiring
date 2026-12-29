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

## Landing Page Showcase Status (Restored to `881a50f` per Owner Request)
- Per explicit owner instruction (*"i want previous landing page as it is"*), `frontend/components/landing/landing-page.tsx`, `frontend/components/landing/product-showcase.tsx`, and `app/api/landing/route.ts` were restored byte-for-byte to commit `881a50f` (with the explicit `"Sample data"` badges preserved on the marketing preview cards).
- **All authenticated portals, backend APIs, analytics, AI prompts, and database scripts remain strictly real-data-only.**
- Dead `"Sample dataset"` / `"Disabled during demo preview"` strings remain removed from `frontend/components/student/analytics-dashboard.tsx`.

## Automated Regression Guard
[`scripts/audit-real-data.mjs`](../scripts/audit-real-data.mjs) (`npm run audit:real-data`) enforces zero sample/mock/demo data across all non-exempt files in `app/` and `frontend/` (explicitly documenting the 2 owner-approved landing showcase files) and runs in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

## Validation Status
- Verified offline by `npm run audit:real-data`, `tests/real-data-integrity.test.mjs`, all existing security/unit/integration suites, ESLint (`0` errors), TypeScript (`EXIT 0`), API policy coverage (`246/246`), and `next build`.
- **Remaining unverified areas:** Live browser screenshot verification against the deployed production URL after push, live execution against a freshly provisioned empty MongoDB Atlas staging database, and live external coding platform syncs (LeetCode, GitHub, Codeforces, CodeChef, AtCoder).
