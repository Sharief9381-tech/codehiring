# File Storage & Document Security

## Upload Controls Implemented (`backend/lib/file-security.ts`, `app/api/student/resume-upload/route.ts`)
- Operational kill switch: `DISABLE_FILE_UPLOADS=true`.
- Fail-closed per-user rate limit (`file_upload`: `5/min`) and account lifetime cap (`2` resumes).
- Explicit extension & MIME allowlist: `pdf`, `doc`, `docx`, `txt` (`MAX_RESUME_BYTES = 5 MB`).
- **Magic-byte signature verification** (`verifyFileMagicBytes`): validates `%PDF-`, OLE2 (`doc`), OOXML ZIP (`docx`), and rejects null bytes/HTML/script headers in `txt`.
- Server-sanitized display filenames (`sanitizeDisplayFilename`) + unique server-controlled `storageKey` (`<timestamp>-<uuid>.<ext>`).
- **Honest scan status:** Stored as `scanStatus: "not_scanned"` when `MALWARE_SCANNER_URL` is unset (never falsely marked clean).
- Sanitized error responses (no raw exception messages leaked).

## Access & Download Security
- Student self-download (`GET /api/student/resume-download`) & college authorized preview (`GET /api/college/students/[id]/resume`) enforce `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, sanitized `Content-Disposition`, verified college membership, and access audit logging.
- Recruiters never receive raw base64 `resumeFile` payloads; contact/resume links require active application or explicit student opt-in.

## External Upgrade Path
When scaling beyond MongoDB-stored resumes, move blobs to private S3/R2 buckets with short-lived presigned URLs, wire `MALWARE_SCANNER_URL` (e.g., ClamAV worker), and process queued `deletion_jobs` via cron.
