# CodeHiring — Route & Action Inventory (Phase 46)

Total pages inspected: **`82`** (`app/**/page.tsx`). Broken internal links: **`0`**. Empty click handlers: **`0`**. `href="#"` placeholders: **`0`**. Native `window.confirm`/`prompt`/`alert`: **`0`**.

| Portal | Count | Routes |
| --- | ---: | --- |
| **Public & Auth** | `24` | `/`, `/about`, `/blog`, `/blog/[slug]`, `/careers`, `/contact`, `/cookies`, `/explore/colleges`, `/explore/drives`, `/explore/recruiters`, `/explore/students`, `/feedback`, `/forgot-password`, `/login`, `/logout`, `/privacy`, `/reset-password/[token]`, `/resume-analyzer`, `/security`, `/signup`, `/status`, `/terms`, `/u/[username]`, `/verify-email` |
| **Student Portal** | `25` | `/student`, `/student/ai`, `/student/analytics`, `/student/applications`, `/student/assessment/[driveId]`, `/student/compare`, `/student/compare/[id]`, `/student/daily-challenge`, `/student/dashboard`, `/student/drives`, `/student/jobs`, `/student/leaderboard`, `/student/learn`, `/student/offers`, `/student/platforms`, `/student/practice`, `/student/practice/aptitude`, `/student/practice/communication`, `/student/prep`, `/student/prep/history`, `/student/problems`, `/student/problems/[slug]`, `/student/profile`, `/student/resume`, `/student/settings/privacy` |
| **College Portal** | `13` | `/college`, `/college/analytics`, `/college/announcements`, `/college/companies`, `/college/dashboard`, `/college/drives`, `/college/leaderboard`, `/college/placements`, `/college/profile`, `/college/reports`, `/college/settings`, `/college/students`, `/college/website-analytics` |
| **Recruiter Portal** | `14` | `/recruiter`, `/recruiter/analytics`, `/recruiter/dashboard`, `/recruiter/drives`, `/recruiter/drives/[id]`, `/recruiter/interviews`, `/recruiter/jobs`, `/recruiter/offers`, `/recruiter/pipeline`, `/recruiter/profile`, `/recruiter/reports`, `/recruiter/search`, `/recruiter/settings`, `/recruiter/shortlists` |
| **Admin Portal** | `2` | `/admin`, `/admin/trust-safety` |
| **Shared Authenticated / Safety** | `4` | `/messages`, `/safety`, `/settings/security`, `/support` |

## Global Error & Recovery Routes
- **`app/not-found.tsx`** — Branded 404 recovery page (`FIXED AND VERIFIED` via HTTP 404 + Playwright render check).
- **`app/error.tsx`** — Global error boundary with `role="alert"` and retry button (`PASS`).

## Verification Classification
- Public/auth/legal/safety/404 pages: `PASS` (rendered & verified in headless Chromium).
- Authenticated portal pages: `PENDING DATABASE` for live authenticated persistence renders; static link/security/policy checks `PASS`.
