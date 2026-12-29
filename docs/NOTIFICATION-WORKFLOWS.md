# Notification Workflows (Phase 33)

- **Core Collections:** `notifications`, `notification_preferences`, `security_events`.
- **Preferences API:** `/api/safety/notification-preferences` (`messages`, `connectionRequests`, `interviewInvitations`, `securityAlerts`, `marketingCommunications`). Marketing defaults to `false`.
- **Deduplication:** Deterministic bucket hashes via `buildNotificationDedupeKey()` in `backend/lib/anti-spam.ts`.
- **Event Sources:** Drive publications, job publications, offers issued (`/api/recruiter/offers`), college announcements, verification transitions, and account security events (MFA/session changes).
- **Email Transport:** Gmail SMTP via `backend/lib/email.ts` (`GMAIL_USER`, `GMAIL_APP_PASSWORD`, explicit timeouts, zero auto-retry on OTPs, `DISABLE_OUTBOUND_EMAIL` kill switch).
- **Pending External:** Optional calendar invite integration (ICS/Google Calendar) and migration to a dedicated high-volume transactional email provider before multi-college scale.
