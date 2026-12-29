/**
 * Phases 19–26 — Canonical Trust & Safety Collection Names, Enums,
 * Reference Generators, and Verified Official India Safety Resources.
 * Pure Node module (zero Next.js / MongoDB imports).
 */
import crypto from "crypto"

export const TRUST_SAFETY_COLLECTIONS = {
  userBlocks: "user_blocks",
  abuseReports: "abuse_reports",
  moderationCases: "moderation_cases",
  moderationActions: "moderation_actions",
  moderationAppeals: "moderation_appeals",
  contactPermissions: "contact_permissions",
  consentHistory: "consent_history",
  conversations: "conversations",
  messages: "messages",
  messageRequests: "message_requests",
  securityEvents: "security_events",
  mfaCredentials: "mfa_credentials",
  supportTickets: "support_tickets",
  notificationPreferences: "notification_preferences",
  spamFingerprints: "spam_fingerprints",
  safetyAlerts: "safety_alerts",
} as const

export const REPORT_CATEGORIES = [
  "recruiter",
  "student",
  "college",
  "fake_company",
  "fake_job",
  "spam_message",
  "harassment",
  "impersonation",
  "payment_demand",
  "other",
] as const
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]

export const REPORT_STATUSES = [
  "submitted",
  "under_review",
  "additional_info_required",
  "action_taken",
  "resolved",
  "dismissed",
  "appealed",
] as const
export type ReportStatus = (typeof REPORT_STATUSES)[number]

export const MODERATION_ACTIONS = [
  "request_clarification",
  "issue_warning",
  "restrict_messaging",
  "restrict_posting",
  "suspend_account",
  "remove_content",
  "revoke_verification",
  "restore_account",
  "resolve_report",
  "reject_report",
  "review_appeal",
] as const
export type ModerationActionType = (typeof MODERATION_ACTIONS)[number]

export const ALERT_SEVERITIES = ["informational", "low", "medium", "high", "critical"] as const
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number]

export const SUPPORT_CATEGORIES = [
  "account_assistance",
  "recruiter_verification",
  "college_verification",
  "safety_concern",
  "privacy_assistance",
  "general",
] as const
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]

export function generateReferenceId(prefix: "RPT" | "TKT" | "ALT" | "CNV"): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "")
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase()
  return `${prefix}-${datePart}-${rand}`
}

/**
 * Verified official Indian government reporting resources.
 * Clearly distinct from CodeHiring's internal moderation & reporting system.
 */
export const INDIA_SAFETY_RESOURCES = [
  {
    id: "trai-dnd",
    name: "TRAI DND (Do Not Disturb)",
    url: "https://anubhav.trai.gov.in/citizen",
    phone: "1909",
    description: "Register preferences and report unsolicited spam calls and SMS messages.",
  },
  {
    id: "chakshu",
    name: "Chakshu — Sanchar Saathi",
    url: "https://sancharsaathi.gov.in/sfc/",
    phone: null,
    description: "Report suspected fraudulent communications received via call, SMS, or WhatsApp.",
  },
  {
    id: "cybercrime",
    name: "National Cyber Crime Reporting Portal",
    url: "https://cybercrime.gov.in/",
    phone: "1930",
    description: "Report online financial fraud (helpline 1930) and cybercrime complaints to law enforcement.",
  },
] as const
