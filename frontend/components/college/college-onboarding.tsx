"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { CheckCircle2, Circle, ArrowRight, Eye, X, Building2 } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

interface OnboardingProps {
  collegeCode: string
  hasInstitutionProfile: boolean
  hasDepartmentsAndBatches: boolean
  studentsCount: number
  companiesCount: number
  drivesCount: number
  onPreviewDemo: () => void
}

export function CollegeOnboarding({
  collegeCode,
  hasInstitutionProfile,
  hasDepartmentsAndBatches,
  studentsCount,
  companiesCount,
  drivesCount,
  onPreviewDemo,
}: OnboardingProps) {
  const storageKey = `codehiring-college-onboarding-dismissed-${collegeCode || "default"}`
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    try {
      if (window.localStorage.getItem(storageKey) === "1") setDismissed(true)
    } catch {
      // Ignore storage errors
    }
  }, [storageKey])

  const steps = [
    {
      key: "profile",
      title: "Complete institution profile",
      description: "Verify your college name, code, and campus location in settings.",
      done: hasInstitutionProfile,
      href: "/college/settings",
      cta: "Open Settings",
    },
    {
      key: "depts",
      title: "Configure departments & graduation batches",
      description: "Departments and batches auto-populate once student records include branch and year.",
      done: hasDepartmentsAndBatches,
      href: "/college/students",
      cta: "View Directory",
    },
    {
      key: "students",
      title: "Register students using your institution code",
      description: collegeCode
        ? `Share code "${collegeCode}" with students so their profiles appear in this workspace.`
        : "Share your institution code with students so they link to your college.",
      done: studentsCount > 0,
      href: "/college/students",
      cta: "Open Students",
    },
    {
      key: "companies",
      title: "Register recruiting companies",
      description: "Add partner organizations, contacts, and MoUs before scheduling drives.",
      done: companiesCount > 0,
      href: "/college/companies",
      cta: "Open Company Network",
    },
    {
      key: "drives",
      title: "Create your first campus drive",
      description: "Publish eligibility criteria, deadlines, and selection stages for students.",
      done: drivesCount > 0,
      href: "/college/drives",
      cta: "Create Campus Drive",
    },
    {
      key: "reports",
      title: "Generate your first placement report",
      description: "Preview A4-printable executive summaries or download CSV exports.",
      done: studentsCount > 0 && drivesCount > 0,
      href: "/college/reports",
      cta: "Open Reports",
    },
  ]

  const completed = steps.filter((s) => s.done).length
  const pct = Math.round((completed / steps.length) * 100)

  // Auto-hide once all setup steps are complete or dismissed by administrator
  if (dismissed || completed === steps.length) return null

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(storageKey, "1")
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <section
      aria-label="Institution setup checklist"
      className="rounded-xl border border-border bg-card overflow-hidden"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/70 px-5 py-4 bg-muted/20">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
            <Building2 className="h-4 w-4 text-violet-700 dark:text-violet-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Institution Setup Checklist ({completed} of {steps.length} complete)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Complete these steps to populate live placement analytics, reporting, and recruitment tracking.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onPreviewDemo}
            className="gap-1.5 text-xs"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview Demo Institution
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            aria-label="Dismiss setup checklist"
            title="Dismiss setup checklist"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Progress track */}
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-muted-foreground">Setup progress</span>
          <span className="font-semibold tabular-nums text-foreground">{pct}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full rounded-full bg-violet-700 dark:bg-violet-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((step) => (
          <div
            key={step.key}
            className="rounded-lg border border-border/80 bg-background/60 p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-1">
                <p className={`text-sm font-medium ${step.done ? "text-muted-foreground line-through" : "text-foreground"}`}>
                  {step.title}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">{step.description}</p>
              </div>
            </div>
            {!step.done && (
              <Link
                href={step.href}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline w-fit"
              >
                {step.cta}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
