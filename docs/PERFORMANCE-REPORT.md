# CodeHiring — Performance Report (Phase 46)

## Measurement Scope
**Laboratory measurements only** — collected in local headless Chromium (`1440×900`, `next start` compiled production bundle, external analytics/font CDN aborted for deterministic offline measurement). **Not** real-user field telemetry (CrUX / Vercel Speed Insights).

## Measured Laboratory Results (Local `127.0.0.1`)
| Route | TTFB (ms) | DOMContentLoaded (ms) | Load (ms) | CLS | ScrollWidth / InnerWidth |
| --- | ---: | ---: | ---: | ---: | --- |
| `/` | `25` | `170` | `239` | **`0`** | `1440 / 1440` |
| `/login` | `50` | `550` | `602` | **`0`** | `1440 / 1440` |
| `/signup` | `12` | `117` | `153` | **`0`** | `1440 / 1440` |
| `/safety` | `39` | `199` | `233` | **`0`** | `1440 / 1440` |
| `/privacy` | `26` | `114` | `142` | **`0`** | `1440 / 1440` |
| `/this-does-not-exist-p46` (404) | `23` | `106` | `127` | **`0`** | `1440 / 1440` |

## Targets vs Lab Status
- **CLS (< 0.1):** **`0`** across all 6 measured routes (`PASS` — lab).
- **LCP (< 2.5 s) & INP (< 200 ms):** Not reliably captured with external webfont requests aborted in offline sandbox; must be measured against staging/production with real network & Vercel Speed Insights (`PENDING EXTERNAL SERVICE`).

## Optimizations Verified
- Eliminated cascading synchronous `setState`-in-`useEffect` calls in all Phase 45/46 components (`sidebar.tsx` now uses `useSyncExternalStore`).
- Eliminated impure `Date.now()` calls during render in `student/offers-client.tsx`.
- Removed unused icon import (`Sparkles`) from `sidebar.tsx`.
- Added cancellation flags (`let active = true`) to mount fetch effects in `student-import-panel.tsx`, `recruiter/offers-client.tsx`, `student/offers-client.tsx`, `settings/security/page.tsx`, `student/settings/privacy/page.tsx`, and `admin/trust-safety/page.tsx`.
- Live load testing (e.g., 200+ concurrent campus NAT users): `PENDING DATABASE`.
