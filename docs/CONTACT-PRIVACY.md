# Contact Privacy & Consent Policy (Phase 20)

Source modules: [`backend/lib/contact-privacy.ts`](../backend/lib/contact-privacy.ts), [`app/student/settings/privacy/page.tsx`](../app/student/settings/privacy/page.tsx), [`app/api/safety/contact-permissions/route.ts`](../app/api/safety/contact-permissions/route.ts)

## Privacy-by-Default Principles
1. **Default denied:** Missing, `null`, or invalid preference flags always resolve to `false`.
2. **Independent controls (12):**
   - Public profile visibility
   - Recruiter discoverability
   - Coding statistics visibility
   - Student comparison participation & cross-college comparison
   - Direct recruiter messages
   - Interview invitations
   - Phone number sharing
   - Email address sharing
   - Resume sharing
   - College visibility
   - Marketing communications
3. **Connection ≠ Disclosure:** Accepting a recruiter connection or hiring request **never** automatically reveals phone number, email, WhatsApp, residential address, or private resume.
4. **Explicit, scoped consent workflow:** Verified recruiter requests specific fields + purpose → student approves selected fields with optional expiration (e.g., 30 days) or rejects → student can withdraw consent immediately at any time.
5. **Consent history:** Every request, approval, rejection, withdrawal, and block-triggered revocation is recorded in `consent_history`.
6. **Redacted resume preview:** Students can test automatic removal of emails, phone numbers, WhatsApp links, and pincodes before sharing.
7. **Downloaded copy disclosure:** Withdrawing consent stops all future access immediately; previously downloaded copies cannot be automatically recalled.
