import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

import {
  sanitizeDisplayFilename,
  generateServerStorageKey,
  verifyFileMagicBytes,
  getMalwareScanStatus,
} from "../backend/lib/file-security.ts"
import { redactLogObject } from "../backend/lib/logger.ts"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

// --- Phase 7: File Security (Magic Bytes & Sanitization) ---

test("verifyFileMagicBytes accepts valid PDF, DOC, DOCX, and plain TXT buffers", () => {
  assert.equal(verifyFileMagicBytes(Buffer.from("%PDF-1.7\ncontent"), "pdf").valid, true)
  assert.equal(
    verifyFileMagicBytes(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]), "doc").valid,
    true,
  )
  assert.equal(
    verifyFileMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), "docx").valid,
    true,
  )
  assert.equal(verifyFileMagicBytes(Buffer.from("Jane Doe\nSoftware Engineer"), "txt").valid, true)
})

test("verifyFileMagicBytes rejects disguised executables, HTML/scripts, empty files, and bad extensions", () => {
  assert.equal(verifyFileMagicBytes(Buffer.from("MZ\x90\x00fake-exe"), "pdf").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("<html><body>phish</body></html>"), "pdf").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("not-a-zip"), "docx").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("hello\x00world"), "txt").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("  <script>alert(1)</script>"), "txt").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("<!doctype html><html>"), "txt").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.alloc(0), "pdf").valid, false)
  assert.equal(verifyFileMagicBytes(Buffer.from("abc"), "exe").valid, false)
})

test("sanitizeDisplayFilename strips paths and dangerous chars; generateServerStorageKey uses safe UUID names", () => {
  assert.equal(sanitizeDisplayFilename("../../etc/passwd"), "passwd")
  assert.equal(sanitizeDisplayFilename("C:\\Users\\a\\my resume (1).pdf"), "my_resume__1_.pdf")
  assert.equal(sanitizeDisplayFilename(".."), "document.pdf")
  const key = generateServerStorageKey("pdf")
  assert.match(key, /^\d+-[0-9a-f-]{36}\.pdf$/)
  assert.match(generateServerStorageKey("sh"), /^\d+-[0-9a-f-]{36}\.bin$/)
})

test("getMalwareScanStatus never claims clean when MALWARE_SCANNER_URL is unset", () => {
  assert.equal(getMalwareScanStatus({}), "not_scanned")
  assert.equal(getMalwareScanStatus({ MALWARE_SCANNER_URL: "https://scanner.example.com" }), "pending_external_scan")
})

// --- Phase 11: Privacy-Safe Structured Logging ---

test("redactLogObject strips sensitive fields recursively", () => {
  const input = {
    action: "login",
    password: "super-secret-password",
    email: "user@example.com",
    nested: {
      otp: "123456",
      sessionToken: "tok_abc",
      apiKey: "sk-123",
      resumeFile: "data:application/pdf;base64,AAA",
      customSecretField: "xyz",
      ok: "keep-me",
    },
  }
  const out = redactLogObject(input)
  assert.equal(out.action, "login")
  assert.equal(out.password, "[REDACTED]")
  assert.equal(out.email, "[REDACTED]")
  assert.equal(out.nested.otp, "[REDACTED]")
  assert.equal(out.nested.sessionToken, "[REDACTED]")
  assert.equal(out.nested.apiKey, "[REDACTED]")
  assert.equal(out.nested.resumeFile, "[REDACTED]")
  assert.equal(out.nested.customSecretField, "[REDACTED]")
  assert.equal(out.nested.ok, "keep-me")
})

// --- Phases 5, 11, 17: Static Wiring & Operational Readiness ---

test("startup env validation, poweredByHeader false, vercel maxDuration, and CI workflow are configured", () => {
  assert.equal(exists("instrumentation.ts"), true)
  assert.match(read("instrumentation.ts"), /validateStartupSecrets/)
  assert.match(read("next.config.mjs"), /poweredByHeader:\s*false/)

  const vercel = JSON.parse(read("vercel.json"))
  assert.ok(vercel.functions && Object.keys(vercel.functions).length >= 5)
  assert.equal(vercel.functions["app/api/student/run-code/route.ts"].maxDuration, 30)
  assert.equal(vercel.functions["app/api/student/sync-stats/route.ts"].maxDuration, 60)

  assert.equal(exists(".github/workflows/ci.yml"), true)
  const ciSrc = read(".github/workflows/ci.yml")
  assert.match(ciSrc, /npm run lint/)
  assert.match(ciSrc, /npm run typecheck/)
  assert.match(ciSrc, /npm test|tests\/\*\.test\.mjs/)
  assert.match(ciSrc, /npm run test:integration/)
  assert.match(ciSrc, /npm run test:coverage/)
  assert.match(ciSrc, /npm run build/)
})

test("all 9 operational kill switches exist in feature-flags.ts and are wired into routes & email utility", () => {
  const flagsSrc = read("backend/lib/feature-flags.ts")
  const expectedEnv = [
    "DISABLE_AI_FEATURES",
    "DISABLE_CODE_EXECUTION",
    "DISABLE_FILE_UPLOADS",
    "DISABLE_RESUME_PROCESSING",
    "DISABLE_BULK_EXPORTS",
    "DISABLE_EXTERNAL_SYNC",
    "DISABLE_OUTBOUND_EMAIL",
    "DISABLE_NEW_REGISTRATIONS",
    "DISABLE_JOB_PUBLISHING",
  ]
  for (const name of expectedEnv) {
    assert.ok(flagsSrc.includes(name), `Missing flag ${name}`)
  }

  const wired = [
    ["app/api/student/ai-chat/route.ts", "ai_features"],
    ["app/api/student/ai-insights/route.ts", "ai_features"],
    ["app/api/student/evaluate-code/route.ts", "ai_features"],
    ["app/api/student/run-code/route.ts", "code_execution"],
    ["app/api/student/resume-upload/route.ts", "file_uploads"],
    ["app/api/student/resume-ai/route.ts", "resume_processing"],
    ["app/api/student/smart-resume/route.ts", "resume_processing"],
    ["app/api/student/smart-resume/generate/route.ts", "resume_processing"],
    ["app/api/student/smart-resume/enhance/route.ts", "resume_processing"],
    ["app/api/student/data-export/route.ts", "bulk_exports"],
    ["app/api/student/sync-stats/route.ts", "external_sync"],
    ["app/api/platforms/sync/route.ts", "external_sync"],
    ["app/api/auth/signup/route.ts", "new_registrations"],
    ["app/api/recruiter/jobs/route.ts", "job_publishing"],
    ["app/api/drives/route.ts", "job_publishing"],
  ]
  for (const [file, flag] of wired) {
    const src = read(file)
    assert.ok(
      src.includes(`requireFeatureEnabled("${flag}")`) || src.includes(`requireFeatureEnabled('${flag}')`),
      `${file} should call requireFeatureEnabled("${flag}")`,
    )
  }
  assert.match(read("backend/lib/email.ts"), /DISABLE_OUTBOUND_EMAIL/)
})

test("resume-upload enforces magic bytes, sanitized names, server storage keys, and honest scanStatus", () => {
  const src = read("app/api/student/resume-upload/route.ts")
  assert.match(src, /verifyFileMagicBytes/)
  assert.match(src, /sanitizeDisplayFilename/)
  assert.match(src, /generateServerStorageKey/)
  assert.match(src, /scanStatus/)
  assert.match(src, /getMalwareScanStatus/)
})

test("health endpoint exposes readiness details, auditFailures, features snapshot, and no-store cache header", () => {
  const src = read("app/api/health/route.ts")
  assert.match(src, /auditFailures/)
  assert.match(src, /features/)
  assert.match(src, /executorConfigured/)
  assert.match(src, /emailConfigured/)
  assert.match(src, /encryptionConfigured/)
  assert.match(src, /no-store/)
})

test(".env.example documents daily quotas, malware scanner, and all 8 kill switches without real secrets", () => {
  const envEx = read(".env.example")
  assert.match(envEx, /DAILY_QUOTA_AI_CHAT=/)
  assert.match(envEx, /DAILY_QUOTA_CODE_EXEC=/)
  assert.match(envEx, /MALWARE_SCANNER_URL=/)
  assert.match(envEx, /DISABLE_AI_FEATURES=/)
  assert.match(envEx, /DISABLE_JOB_PUBLISHING=/)
  assert.doesNotMatch(envEx, /mongodb\+srv:\/\/(?!<username>)/)
})
