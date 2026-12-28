export const COLLEGE_REQUIRED_FIELD_LABELS: Record<string, string> = {
  collegeName: "Official College Name",
  collegeCode: "College Code",
  location: "Campus Location",
  placementOfficerName: "Placement Officer Name",
  website: "Official Website",
  departments: "At least one branch",
}

export function getMissingCollegeProfileFields(college: Record<string, any> | null | undefined): string[] {
  if (!college) return Object.values(COLLEGE_REQUIRED_FIELD_LABELS)
  const missing: string[] = []
  if (!String(college.collegeName ?? "").trim()) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.collegeName)
  if (!String(college.collegeCode ?? "").trim()) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.collegeCode)
  if (!String(college.location ?? "").trim()) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.location)
  if (!String(college.placementOfficerName ?? "").trim()) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.placementOfficerName)
  if (!String(college.website ?? "").trim()) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.website)
  const depts = Array.isArray(college.departments) ? college.departments.filter((d: any) => String(d ?? "").trim()) : []
  if (depts.length === 0) missing.push(COLLEGE_REQUIRED_FIELD_LABELS.departments)
  return missing
}

export function isCollegeProfileComplete(college: Record<string, any> | null | undefined): boolean {
  return getMissingCollegeProfileFields(college).length === 0
}
