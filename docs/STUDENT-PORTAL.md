# Student Portal Reference (Phase 28)

## Implemented Routes & Capabilities
- **Dashboard & Profile:** `/student/dashboard`, `/student/profile` (skills, projects, education, college link, privacy/security settings).
- **Coding Platforms & Sync:** `/student/platforms` (`/api/platforms`, `/api/platforms/link`, `/api/platforms/verify`, `/api/platforms/sync`, `/api/student/sync-stats`) — GitHub, LeetCode, Codeforces, CodeChef, HackerRank, GeeksforGeeks, HackerEarth, AtCoder. Read-only; preserves last synced timestamp on provider failure.
- **Analytics & Comparison:** `/student/analytics`, `/student/compare` (`/api/student/analytics`, `/api/student/compare`) — equal date windows, no cross-platform rating mixing, privacy-by-default opt-in.
- **Practice & Assessments:** `/student/practice`, `/student/problems`, `/student/prep`, `/student/daily-challenge` — static educational question banks + isolated `code-executor` (`run-code`).
- **Jobs, Drives & Offers:** `/student/jobs`, `/student/drives`, `/student/applications`, **`/api/student/offers`** (accept/decline unexpired issued offers; acceptance records `placement_outcomes`).
- **Resume & AI Tools:** `/student/resume`, `/student/ai` — magic-byte validated upload, redacted preview, budgeted AI feedback (`enforceResourceBudget`, `DISABLE_RESUME_PROCESSING`, `DISABLE_AI_FEATURES`).
- **Privacy & Security:** `/student/settings/privacy` (12 independent consent controls), `/settings/security` (TOTP MFA, WebAuthn passkeys, active sessions), `/messages`, `/support`, `/safety`.
