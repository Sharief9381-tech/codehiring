# UI/UX & Accessibility Audit (Phase 27)

## Implemented Standards
- **Brand & Themes:** Preserved existing violet brand identity with balanced dark and light themes across all four portals (`next-themes`).
- **Layout Shell:** Consistent sidebar, sticky top header (`DashboardShell`), mobile slide-over drawer, and accessible navigation dropdown (`frontend/components/dashboard/sidebar.tsx`).
- **Forms & Feedback:** Consistent validation, disabled submission states, privacy-safe errors, and context-specific empty states (distinguishing `0` vs `—` vs `Not connected` vs `Insufficient data`).
- **Approved Landing Page Exception:** Preserved the exact owner-approved Hero and `"See CodeHiring in Action"` illustrations (with `"Sample data"` pill badges removed and `Sign In` / `Get Started` restored in `header.tsx`), strictly isolated from live APIs and authenticated portals.
- **Public Legal & Security Pages:** Refreshed `/privacy`, `/terms`, `/security` (fixed outdated SHA-256 text to bcrypt cost 12, removed hardcoded `mailto:*@CodeHiring.io`), added `/cookies`, linked `/safety` and `/support`.

## Pending Live Verification (Not Yet Claimed Compliant)
- Manual visual check across all 8 target viewports (`360px`, `390px`, `430px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px`) on a populated staging environment.
- Automated axe-core / manual screen-reader audit targeting **WCAG 2.2 AA**.
