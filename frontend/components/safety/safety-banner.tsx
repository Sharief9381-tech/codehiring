import Link from "next/link"
import { ShieldAlert } from "lucide-react"

export const RECRUITMENT_SAFETY_WARNING_TEXT =
  "Recruitment safety: Never share your OTP, banking credentials or make payments to secure a job. Report suspicious recruiters immediately."

export function RecruitmentSafetyBanner({ compact = false }: { compact?: boolean }) {
  return (
    <div
      role="note"
      aria-label="Recruitment safety notice"
      className={`flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 ${
        compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm"
      }`}
    >
      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <p className="leading-relaxed">
        {RECRUITMENT_SAFETY_WARNING_TEXT}{" "}
        <Link href="/safety" className="font-semibold underline underline-offset-2 hover:opacity-80">
          Safety Resources
        </Link>
      </p>
    </div>
  )
}
