export const RECRUITER_REQUIRED_FIELD_LABELS: Record<string, string> = {
  companyName: "Company Name",
  industry: "Industry",
  companyWebsite: "Company Website",
  headquarters: "Headquarters Location",
  designation: "Designation",
  companyDescription: "Company Description",
}

export function getMissingRecruiterProfileFields(
  recruiter: Record<string, any> | null | undefined,
): string[] {
  if (!recruiter) return Object.values(RECRUITER_REQUIRED_FIELD_LABELS)
  const missing: string[] = []
  if (!String(recruiter.companyName ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.companyName)
  if (!String(recruiter.industry ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.industry)
  if (!String(recruiter.companyWebsite ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.companyWebsite)
  if (!String(recruiter.headquarters ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.headquarters)
  if (!String(recruiter.designation ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.designation)
  if (!String(recruiter.companyDescription ?? "").trim()) missing.push(RECRUITER_REQUIRED_FIELD_LABELS.companyDescription)
  return missing
}

export function isRecruiterProfileComplete(
  recruiter: Record<string, any> | null | undefined,
): boolean {
  return getMissingRecruiterProfileFields(recruiter).length === 0
}
