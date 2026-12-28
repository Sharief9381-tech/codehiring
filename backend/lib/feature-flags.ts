/**
 * Phase 17 Operational Kill Switches / Feature Flags.
 * Allows authorized operators to temporarily disable high-cost or sensitive subsystems
 * via Vercel environment variables without losing any user data.
 *
 * All features default to ENABLED unless explicitly set to "true" / "1".
 */
import { NextResponse } from "next/server"

export type OperationalFlag =
  | "ai_features"
  | "code_execution"
  | "file_uploads"
  | "resume_processing"
  | "bulk_exports"
  | "external_sync"
  | "outbound_email"
  | "new_registrations"
  | "job_publishing"

const FLAG_ENV_MAP: Readonly<Record<OperationalFlag, string>> = {
  ai_features:       "DISABLE_AI_FEATURES",
  code_execution:    "DISABLE_CODE_EXECUTION",
  file_uploads:      "DISABLE_FILE_UPLOADS",
  resume_processing: "DISABLE_RESUME_PROCESSING",
  bulk_exports:      "DISABLE_BULK_EXPORTS",
  external_sync:     "DISABLE_EXTERNAL_SYNC",
  outbound_email:    "DISABLE_OUTBOUND_EMAIL",
  new_registrations: "DISABLE_NEW_REGISTRATIONS",
  job_publishing:    "DISABLE_JOB_PUBLISHING",
}

const FLAG_MESSAGES: Readonly<Record<OperationalFlag, string>> = {
  ai_features:       "AI features are temporarily unavailable for maintenance. Your data is safe.",
  code_execution:    "Code execution is temporarily unavailable for maintenance. Please try again later.",
  file_uploads:      "File uploads are temporarily paused for maintenance. Existing files remain accessible.",
  resume_processing: "Resume analysis and processing are temporarily paused for maintenance. Your saved resume is safe.",
  bulk_exports:      "Data exports are temporarily paused for maintenance. Please try again shortly.",
  external_sync:     "External coding platform synchronization is temporarily paused.",
  outbound_email:    "Email delivery is temporarily paused. Please try again shortly.",
  new_registrations: "New account registrations are temporarily paused. Existing users can still sign in.",
  job_publishing:    "Publishing new jobs and drives is temporarily paused for maintenance.",
}

export function isFeatureDisabled(
  flag: OperationalFlag,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = String(env[FLAG_ENV_MAP[flag]] ?? "").trim().toLowerCase()
  return raw === "true" || raw === "1" || raw === "yes"
}

export function requireFeatureEnabled(
  flag: OperationalFlag,
  env: NodeJS.ProcessEnv = process.env,
): NextResponse | null {
  if (!isFeatureDisabled(flag, env)) return null
  return NextResponse.json(
    { error: FLAG_MESSAGES[flag], code: "FEATURE_TEMPORARILY_DISABLED", feature: flag },
    { status: 503 },
  )
}

export function getOperationalFlagsSnapshot(
  env: NodeJS.ProcessEnv = process.env,
): Record<OperationalFlag, boolean> {
  return {
    ai_features:       !isFeatureDisabled("ai_features", env),
    code_execution:    !isFeatureDisabled("code_execution", env),
    file_uploads:      !isFeatureDisabled("file_uploads", env),
    resume_processing: !isFeatureDisabled("resume_processing", env),
    bulk_exports:      !isFeatureDisabled("bulk_exports", env),
    external_sync:     !isFeatureDisabled("external_sync", env),
    outbound_email:    !isFeatureDisabled("outbound_email", env),
    new_registrations: !isFeatureDisabled("new_registrations", env),
    job_publishing:    !isFeatureDisabled("job_publishing", env),
  }
}
