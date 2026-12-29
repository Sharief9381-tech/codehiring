# Moderation Guidelines & Scam Prevention (Phases 22–23, 25)

## Zero-Fee Recruitment Policy
Recruiters must **never** request money, registration fees, refundable security deposits, offer-letter payments, OTPs, PINs, CVVs, or banking passwords as a condition of recruitment.

## Mandatory Safety Warning
> "Recruitment safety: Never share your OTP, banking credentials or make payments to secure a job. Report suspicious recruiters immediately."

## Automated Content Screening Rules (`backend/lib/recruitment-safety.ts`)
- Flags: `registration_fee`, `security_deposit`, `offer_payment`, `otp_request`, `banking_credentials`, `payment_link`, `unrealistic_promise`.
- Context-aware negation filter avoids flagging legitimate disclosures (e.g., *"zero registration fee"*, *"we never ask for OTP"*).
- Outcomes: `allowed`, `warning_displayed`, `pending_manual_review`.
- **No automated permanent bans:** Keyword matches and unverified report counts **never** permanently suspend an account.

## Blocking & Reporting Rules
- **Symmetric blocking:** Prevents new messages, contact requests, and revokes future contact permissions without unnecessarily disclosing who blocked whom.
- **Reporter confidentiality:** Ordinary users, recruiters, and unrelated colleges cannot see reporter identities or other users' reports.
- **Report statuses:** `submitted`, `under_review`, `additional_info_required`, `action_taken`, `resolved`, `dismissed`, `appealed`.
- **Human accountability:** Every consequential moderator action in `/admin/trust-safety` requires explicit confirmation, a documented reason (min 5 chars), and writes an immutable entry to `audit_logs`.

## Appeals
Users impacted by moderation actions may submit an appeal via `/api/safety/appeals` (`APL-*`). Appeals are reviewed independently by authorized administrators and recorded in `decisionHistory`.
