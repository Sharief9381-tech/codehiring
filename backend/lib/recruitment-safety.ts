/**
 * Phase 22 — Fake Recruiter & Job Scam Detection Utility.
 * Pure Node module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * IMPORTANT SAFETY PRINCIPLES:
 *   - Never permanently suspends accounts solely from keyword matching.
 *   - Context-aware: avoids flagging legitimate educational or salary/CTC discussions.
 *   - Outcomes: "allowed" | "warning_displayed" | "pending_manual_review".
 */

export const RECRUITMENT_SAFETY_WARNING =
  "Recruitment safety: Never share your OTP, banking credentials or make payments to secure a job. Report suspicious recruiters immediately."

export type ModerationOutcome = "allowed" | "warning_displayed" | "pending_manual_review"

export interface SafetyRule {
  id: string
  category:
    | "registration_fee"
    | "security_deposit"
    | "offer_payment"
    | "otp_request"
    | "banking_credentials"
    | "payment_link"
    | "impersonation_signal"
    | "unrealistic_promise"
  severity: "warning" | "review"
  pattern: RegExp
  description: string
}

export const DEFAULT_SAFETY_RULES: ReadonlyArray<SafetyRule> = [
  {
    id: "registration_fee",
    category: "registration_fee",
    severity: "review",
    pattern: /\b(?:registration|interview|application|processing|verification|laptop|training)\s+fee\b/i,
    description: "Requests or mentions a recruitment-related fee.",
  },
  {
    id: "security_deposit",
    category: "security_deposit",
    severity: "review",
    pattern: /\b(?:refundable\s+)?security\s+deposit\b|\bcaution\s+deposit\b/i,
    description: "Requests a refundable security or caution deposit.",
  },
  {
    id: "offer_payment",
    category: "offer_payment",
    severity: "review",
    pattern: /\b(?:pay|transfer|send)\s+(?:rs\.?|inr|₹|\$)?\s*\d[\d,]*\s*(?:for|to\s+(?:confirm|get|receive|secure))\s+(?:the\s+)?(?:job|offer|slot|interview|letter)\b/i,
    description: "Requests payment to confirm or secure an offer or interview.",
  },
  {
    id: "otp_request",
    category: "otp_request",
    severity: "review",
    pattern: /\b(?:share|send|give|tell|forward)\s+(?:me\s+)?(?:your\s+)?(?:otp|one[\s-]time\s+password|verification\s+code|upi\s+pin|cvv|atm\s+pin)\b/i,
    description: "Asks the recipient to share an OTP, PIN, or CVV.",
  },
  {
    id: "banking_credentials",
    category: "banking_credentials",
    severity: "review",
    pattern: /\b(?:net\s*banking|bank(?:ing)?)\s+(?:password|login|credentials)\b|\bcard\s+number\s+and\s+cvv\b/i,
    description: "Requests banking credentials or sensitive financial secrets.",
  },
  {
    id: "payment_link",
    category: "payment_link",
    severity: "warning",
    pattern: /\b(?:upi:\/\/pay|razorpay\.me|paytm\.me|paypal\.me|phonepe\.com\/pay|gpay)\b/i,
    description: "Contains a direct payment collection link.",
  },
  {
    id: "unrealistic_promise",
    category: "unrealistic_promise",
    severity: "warning",
    pattern: /\b(?:100%\s+guaranteed\s+job|no\s+interview\s+direct\s+joining|earn\s+(?:₹|rs\.?)\s*\d[\d,]*\s*daily\s+work\s+from\s+home)\b/i,
    description: "Contains misleading guaranteed-job or unrealistic-earning language.",
  },
]

// Explicit benign educational / negation context (e.g. "zero registration fee", "no deposit required", "we never ask for OTP")
const BENIGN_CONTEXT_RE = /\b(?:no|zero|free\s+of|never|without|do\s+not|don['’]t)\s+(?:any\s+)?(?:registration|interview|application|processing|security|caution|mandatory|share|ask|charge|pay|deposit|fee|fees|otp)/i

export interface SafetyEvaluation {
  outcome: ModerationOutcome
  flags: Array<{ id: string; category: string; severity: "warning" | "review"; description: string }>
  warningText: string | null
  requiresManualReview: boolean
}

export function evaluateRecruitmentSafety(
  text: string,
  rules: ReadonlyArray<SafetyRule> = DEFAULT_SAFETY_RULES,
): SafetyEvaluation {
  const input = String(text ?? "")
  if (!input.trim()) {
    return { outcome: "allowed", flags: [], warningText: null, requiresManualReview: false }
  }

  const flags: SafetyEvaluation["flags"] = []
  for (const rule of rules) {
    const match = rule.pattern.exec(input)
    if (!match) continue

    // Check local sentence window (±45 chars before match) for explicit negation / educational warning
    const start = Math.max(0, match.index - 45)
    const prefix = input.slice(start, match.index + match[0].length)
    if (BENIGN_CONTEXT_RE.test(prefix)) continue

    flags.push({
      id: rule.id,
      category: rule.category,
      severity: rule.severity,
      description: rule.description,
    })
  }

  if (flags.length === 0) {
    return { outcome: "allowed", flags: [], warningText: null, requiresManualReview: false }
  }

  const hasReview = flags.some((f) => f.severity === "review")
  return {
    outcome: hasReview ? "pending_manual_review" : "warning_displayed",
    flags,
    warningText: RECRUITMENT_SAFETY_WARNING,
    requiresManualReview: hasReview,
  }
}
