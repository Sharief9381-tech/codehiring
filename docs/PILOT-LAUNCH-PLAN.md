# Controlled Pilot & Launch Plan (Phases 43–44)

**Status: Awaiting owner authorization & staging DB setup.** Do **not** contact real institutions, students, or recruiters or publish an unrestricted launch without explicit owner approval.

## Controlled Pilot Scope
- **1** verified participating college with authorized placement officer(s).
- Small consenting cohort of students (opt-in privacy settings explained clearly).
- **1–3** admin-verified recruiter accounts running a legitimate, zero-fee hiring drive.

## Phase 43 Staging Exit Checklist (Before Pilot)
- [ ] Separate staging Atlas DB provisioned, migrations dry-run & applied.
- [ ] `npm run test:e2e` Playwright flows executed against staging DB (signup, verification, membership approval, platform sync, apply, offer accept, consent grant/withdraw, block/report, admin review).
- [ ] Gmail SMTP OTP & reset delivery verified (5-minute expiry).
- [ ] Isolated `code-executor` live sandbox tests pass (`RUN_SANDBOX_TESTS=1`).
- [ ] `GET /api/health` uptime monitor active with `auditFailures: 0`.
- [ ] Atlas snapshot restore drill completed and timed.
- [ ] Legal review completed for `/privacy`, `/terms`, `/cookies`, and `DATA-RETENTION.md`.

## Pilot Support & Rollback
- Support routed exclusively through `/support` (`TKT-*` tickets) and `/safety`.
- Emergency subsystem containment via `DISABLE_*` kill switches (no data loss).
- Immediate deployment rollback via Vercel → Promote last known-good build.
