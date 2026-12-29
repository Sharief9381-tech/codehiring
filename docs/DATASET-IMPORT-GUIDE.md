# Dataset Import Guide (Phase 42.3)

**Status: Awaiting actual dataset and owner authorization.**

## Safety Guarantees
- Never invents missing values.
- Never creates fake institutional relationships.
- Never auto-verifies imported colleges or companies (defaults to `pending_verification`).
- Never generates usable login passwords for imported students (creates `pending_claim` invitations requiring student email verification).

## Step 1 — Dry-Run Validation (Read-Only, Zero DB Access)
```bash
node backend/scripts/validate-dataset-import.mjs --file ./data/students.csv --entity students
node backend/scripts/validate-dataset-import.mjs --file ./data/colleges.csv --entity colleges
node backend/scripts/validate-dataset-import.mjs --file ./data/companies.csv --entity companies
```
Inspect `validRecords`, `invalidRecords`, `duplicateCount`, and `sampleInvalid`.

## Step 2 — College-Portal CSV Onboarding Template
Verified colleges can download the blank template at `GET /api/college/students/import?template=1`, preview rows via `POST /api/college/students/import` (`commit: false`), resolve all errors/duplicates, then commit `pending_claim` invitations (`commit: true`).
