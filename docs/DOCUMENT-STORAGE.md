# Document Storage & Security (Phase 36)

Source modules: [`backend/lib/file-security.ts`](../backend/lib/file-security.ts), [`backend/lib/document-security.ts`](../backend/lib/document-security.ts).

## Document Categories & Policies
| Category | Max Size | Allowed Extensions | Private Only | Default Retention |
| --- | --- | --- | --- | --- |
| `resume` | 5 MB | `pdf`, `doc`, `docx`, `txt` | Yes | 730 days |
| `certificate` | 5 MB | `pdf`, `png`, `jpg`, `jpeg` | Yes | 1,095 days |
| `profile_image` | 2 MB | `png`, `jpg`, `jpeg`, `webp` | No | 730 days |
| `college_verification` | 10 MB | `pdf`, `png`, `jpg`, `jpeg` | Yes | 1,825 days |
| `company_verification` | 10 MB | `pdf`, `png`, `jpg`, `jpeg` | Yes | 1,825 days |
| `offer_letter` | 5 MB | `pdf` | Yes | 1,825 days |

## Security Controls
- **Magic-byte signature checks:** Rejects disguised executables/HTML/null-byte text uploads.
- **Server-controlled storage keys & sanitized display filenames.**
- **Short-lived HMAC signed download tokens:** Bound to `documentId + viewerId + expiry` (default 5 min, max 15 min) verified via `crypto.timingSafeEqual`.
- **Honest malware scanning status:** Explicitly reports `scanStatus: "not_scanned"` when `MALWARE_SCANNER_URL` is unset (never falsely reports `"clean"`).
- **Future scaling:** Migrate `users.resumeFile` from MongoDB to private S3/R2 bucket with ClamAV scanning before high student volume.
