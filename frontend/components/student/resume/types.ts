export type ResumeSectionKey =
  | "personal"
  | "summary"
  | "education"
  | "skills"
  | "projects"
  | "experience"
  | "certifications"
  | "achievements"

export interface EducationEntry {
  id: string
  degree: string
  institution: string
  graduationYear: string
  cgpa: string
}

export interface ProjectEntry {
  id: string
  name: string
  description: string
  technologies: string
  githubUrl: string
}

export interface ExperienceEntry {
  id: string
  role: string
  company: string
  duration: string
  description: string
}

export interface CertificationEntry {
  id: string
  name: string
  issuer: string
  year: string
}

export interface AchievementEntry {
  id: string
  title: string
  detail: string
}

export interface ResumeData {
  personal: {
    name: string
    email: string
    phone: string
    location: string
    linkedinUrl: string
    githubUrl: string
  }
  summary: string
  education: EducationEntry[]
  skills: string[]
  projects: ProjectEntry[]
  experience: ExperienceEntry[]
  certifications: CertificationEntry[]
  achievements: AchievementEntry[]
  sectionOrder: ResumeSectionKey[]
}

export interface ResumeVersion {
  id: string
  name: string
  rolePreset: string
  isPrimary: boolean
  updatedAt: string
  data: ResumeData
}

export interface UploadedResumeRecord {
  id: string
  fileName: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
  isPrimary: boolean
  source: "server" | "local"
  dataUri?: string
}

export const ROLE_PRESETS = [
  "Python Developer",
  "Full Stack Developer",
  "Java Developer",
  "Data Analyst",
  "AI/ML Engineer",
] as const

export const DEFAULT_SECTION_ORDER: ResumeSectionKey[] = [
  "summary",
  "education",
  "skills",
  "projects",
  "experience",
  "certifications",
  "achievements",
]

export const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  personal: "Personal Details",
  summary: "Professional Summary",
  education: "Education",
  skills: "Technical Skills",
  projects: "Projects",
  experience: "Experience",
  certifications: "Certifications",
  achievements: "Achievements",
}

export function uid(prefix = "id"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function fmtBytes(b: number): string {
  if (!Number.isFinite(b) || b <= 0) return "0 B"
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

export function formatExtLabel(fileName: string, mimeType?: string): string {
  const ext = fileName.split(".").pop()?.toUpperCase()
  if (ext && ["PDF", "DOCX", "DOC", "TXT"].includes(ext)) return ext
  if (mimeType?.includes("pdf")) return "PDF"
  if (mimeType?.includes("wordprocessingml")) return "DOCX"
  if (mimeType?.includes("msword")) return "DOC"
  return "FILE"
}

export function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** Build initial resume data strictly from real profile fields (no invented facts). */
export function buildInitialResumeData(student: any): ResumeData {
  const lp = (student?.linkedPlatforms || {}) as Record<string, any>
  const achievements: AchievementEntry[] = []

  for (const [pid, raw] of Object.entries(lp)) {
    const s = raw && typeof raw === "object" ? raw.stats : null
    if (!s || !raw?.username) continue
    const label = pid.charAt(0).toUpperCase() + pid.slice(1)
    const solved = Number(s.totalSolved ?? s.problemsSolved ?? 0)
    const rating = Number(s.contestRating ?? s.currentRating ?? s.rating ?? 0)
    const contribs = Number(s.totalContributions ?? 0)
    if (pid === "github" && contribs > 0) {
      achievements.push({
        id: uid("ach"),
        title: `GitHub (@${raw.username})`,
        detail: `${contribs.toLocaleString("en-US")} contributions across ${Number(s.publicRepos ?? 0)} public repositories.`,
      })
    } else if (solved > 0 || rating > 0) {
      const parts = [
        solved > 0 ? `${solved} problems solved` : "",
        rating > 0 ? `rating ${Math.round(rating)}` : "",
      ].filter(Boolean)
      achievements.push({
        id: uid("ach"),
        title: `${label} (@${raw.username})`,
        detail: parts.join(" · "),
      })
    }
  }

  const education: EducationEntry[] = []
  if (student?.degree || student?.branch || student?.collegeName || student?.collegeCode || student?.graduationYear) {
    education.push({
      id: uid("edu"),
      degree: [student?.degree || "B.Tech", student?.branch ? `in ${student.branch}` : ""].filter(Boolean).join(" "),
      institution: String(student?.collegeName || student?.collegeCode || ""),
      graduationYear: student?.graduationYear ? String(student.graduationYear) : "",
      cgpa: student?.cgpa ? String(student.cgpa) : "",
    })
  }

  return {
    personal: {
      name: String(student?.name ?? ""),
      email: String(student?.email ?? ""),
      phone: String(student?.phone ?? ""),
      location: String(student?.location ?? ""),
      linkedinUrl: String(student?.linkedinUrl ?? ""),
      githubUrl: String(student?.githubUrl ?? ""),
    },
    summary: String(student?.bio ?? ""),
    education,
    skills: Array.isArray(student?.skills) ? student.skills.filter((s: any) => typeof s === "string" && s.trim()) : [],
    projects: [],
    experience: [],
    certifications: [],
    achievements,
    sectionOrder: [...DEFAULT_SECTION_ORDER],
  }
}

export function resumeDataToPlainText(data: ResumeData): string {
  const parts: string[] = [
    data.personal.name,
    [data.personal.email, data.personal.phone, data.personal.location, data.personal.linkedinUrl, data.personal.githubUrl]
      .filter(Boolean)
      .join(" | "),
    data.summary,
    data.education.map((e) => `${e.degree} ${e.institution} ${e.graduationYear} ${e.cgpa}`).join("\n"),
    data.skills.join(", "),
    data.projects.map((p) => `${p.name} ${p.technologies} ${p.description} ${p.githubUrl}`).join("\n"),
    data.experience.map((e) => `${e.role} ${e.company} ${e.duration} ${e.description}`).join("\n"),
    data.certifications.map((c) => `${c.name} ${c.issuer} ${c.year}`).join("\n"),
    data.achievements.map((a) => `${a.title} ${a.detail}`).join("\n"),
  ]
  return parts.filter(Boolean).join("\n\n")
}

export function buildPrintableResumeHTML(data: ResumeData, title?: string): string {
  const safeName = escapeHtml(data.personal.name || "Resume")
  const contactItems = [
    data.personal.email ? escapeHtml(data.personal.email) : "",
    data.personal.phone ? escapeHtml(data.personal.phone) : "",
    data.personal.location ? escapeHtml(data.personal.location) : "",
    data.personal.linkedinUrl
      ? `<a href="${escapeHtml(data.personal.linkedinUrl)}">LinkedIn</a>`
      : "",
    data.personal.githubUrl
      ? `<a href="${escapeHtml(data.personal.githubUrl)}">GitHub</a>`
      : "",
  ]
    .filter(Boolean)
    .join(" · ")

  const renderSection = (key: ResumeSectionKey): string => {
    switch (key) {
      case "summary":
        if (!data.summary.trim()) return ""
        return `<section><h2>Professional Summary</h2><p>${escapeHtml(data.summary)}</p></section>`
      case "education":
        if (data.education.length === 0) return ""
        return `<section><h2>Education</h2>${data.education
          .map(
            (e) =>
              `<div class="entry"><div class="row"><strong>${escapeHtml(e.degree)}</strong><span>${escapeHtml(e.graduationYear)}</span></div><div class="sub">${escapeHtml(e.institution)}${e.cgpa ? ` · CGPA: ${escapeHtml(e.cgpa)}` : ""}</div></div>`,
          )
          .join("")}</section>`
      case "skills":
        if (data.skills.length === 0) return ""
        return `<section><h2>Technical Skills</h2><div class="chips">${data.skills
          .map((sk) => `<span class="chip">${escapeHtml(sk)}</span>`)
          .join("")}</div></section>`
      case "projects":
        if (data.projects.length === 0) return ""
        return `<section><h2>Projects</h2>${data.projects
          .map(
            (p) =>
              `<div class="entry"><div class="row"><strong>${escapeHtml(p.name)}</strong>${p.githubUrl ? `<a href="${escapeHtml(p.githubUrl)}">GitHub</a>` : ""}</div>${p.technologies ? `<div class="sub">${escapeHtml(p.technologies)}</div>` : ""}${p.description ? `<p>${escapeHtml(p.description)}</p>` : ""}</div>`,
          )
          .join("")}</section>`
      case "experience":
        if (data.experience.length === 0) return ""
        return `<section><h2>Experience</h2>${data.experience
          .map(
            (e) =>
              `<div class="entry"><div class="row"><strong>${escapeHtml(e.role)} — ${escapeHtml(e.company)}</strong><span>${escapeHtml(e.duration)}</span></div>${e.description ? `<p>${escapeHtml(e.description)}</p>` : ""}</div>`,
          )
          .join("")}</section>`
      case "certifications":
        if (data.certifications.length === 0) return ""
        return `<section><h2>Certifications</h2><ul>${data.certifications
          .map(
            (c) =>
              `<li><strong>${escapeHtml(c.name)}</strong>${c.issuer ? ` — ${escapeHtml(c.issuer)}` : ""}${c.year ? ` (${escapeHtml(c.year)})` : ""}</li>`,
          )
          .join("")}</ul></section>`
      case "achievements":
        if (data.achievements.length === 0) return ""
        return `<section><h2>Achievements</h2><ul>${data.achievements
          .map((a) => `<li><strong>${escapeHtml(a.title)}</strong>${a.detail ? ` — ${escapeHtml(a.detail)}` : ""}</li>`)
          .join("")}</ul></section>`
      default:
        return ""
    }
  }

  const order = data.sectionOrder.length > 0 ? data.sectionOrder : DEFAULT_SECTION_ORDER
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title || safeName)}</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:'Segoe UI',Arial,sans-serif;color:#18181b;font-size:13px;line-height:1.5;background:#fff}.page{max-width:800px;margin:0 auto;padding:38px 44px}header{border-bottom:2px solid #18181b;padding-bottom:14px;margin-bottom:18px}h1{font-size:26px;font-weight:800;letter-spacing:-0.02em}header .contact{margin-top:6px;font-size:12px;color:#52525b}header a,a{color:#18181b;text-decoration:underline}section{margin-top:16px}h2{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:#27272a;border-bottom:1px solid #d4d4d8;padding-bottom:3px;margin-bottom:8px}.entry{margin-bottom:10px}.row{display:flex;justify-content:space-between;gap:12px;align-items:baseline}.sub{font-size:12px;color:#52525b;margin:2px 0}p{margin-top:3px;color:#27272a;font-size:12.5px}ul{padding-left:18px}li{margin-bottom:4px;font-size:12.5px}.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{border:1px solid #d4d4d8;background:#f4f4f5;border-radius:999px;padding:2px 10px;font-size:11.5px}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="page"><header><h1>${safeName}</h1>${contactItems ? `<div class="contact">${contactItems}</div>` : ""}</header>${order.map(renderSection).join("")}</div></body></html>`
}

export interface JobMatchResult {
  matchedSkills: string[]
  missingKeywords: string[]
  relevantProjects: ProjectEntry[]
  educationNotes: string[]
  relevancePct: number | null
  summary: string
}

const COMMON_TECH_TERMS = [
  "python", "java", "javascript", "typescript", "react", "next.js", "nextjs", "node.js", "nodejs",
  "express", "django", "fastapi", "flask", "spring boot", "sql", "postgresql", "mysql", "mongodb",
  "redis", "docker", "kubernetes", "aws", "azure", "gcp", "git", "ci/cd", "linux", "rest", "api",
  "graphql", "html", "css", "tailwind", "c++", "c#", "go", "golang", "rust", "pandas", "numpy",
  "scikit-learn", "tensorflow", "pytorch", "machine learning", "deep learning", "nlp", "llm", "ai",
  "power bi", "tableau", "excel", "spark", "kafka", "microservices", "dsa", "data structures",
  "algorithms", "system design", "oop", "dbms", "operating systems", "testing", "jest", "playwright",
]

export function extractKeywordsFromText(text: string): string[] {
  const lower = text.toLowerCase()
  const found: string[] = []
  for (const term of COMMON_TECH_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i")
    if (re.test(lower)) found.push(term)
  }
  return found
}

export function evaluateResumeAgainstJob(
  data: ResumeData,
  opts: {
    jobSkills: string[]
    jobText: string
    minCGPA?: number
    allowedBranches?: string[]
    allowedGradYears?: number[]
  },
): JobMatchResult {
  const resumeText = resumeDataToPlainText(data).toLowerCase()
  const skillSet = new Set(data.skills.map((s) => s.toLowerCase().trim()))

  const targetTerms = Array.from(
    new Set([
      ...opts.jobSkills.map((s) => s.trim()).filter(Boolean),
      ...extractKeywordsFromText(opts.jobText),
    ]),
  )

  const matchedSkills: string[] = []
  const missingKeywords: string[] = []

  for (const raw of targetTerms) {
    const lower = raw.toLowerCase()
    const inSkills = skillSet.has(lower)
    const inBody = resumeText.includes(lower)
    if (inSkills || inBody) {
      if (!matchedSkills.some((m) => m.toLowerCase() === lower)) matchedSkills.push(raw)
    } else {
      if (!missingKeywords.some((m) => m.toLowerCase() === lower)) missingKeywords.push(raw)
    }
  }

  const relevantProjects = data.projects.filter((p) => {
    const hay = `${p.name} ${p.technologies} ${p.description}`.toLowerCase()
    return matchedSkills.some((m) => hay.includes(m.toLowerCase()))
  })

  const educationNotes: string[] = []
  const primaryEdu = data.education[0]
  if (!primaryEdu) {
    educationNotes.push("Add your education details to check degree, branch, CGPA, and graduation year eligibility.")
  } else {
    if (opts.minCGPA && opts.minCGPA > 0) {
      const cgpaNum = parseFloat(primaryEdu.cgpa)
      if (!Number.isFinite(cgpaNum)) {
        educationNotes.push(`Job lists minimum CGPA ${opts.minCGPA}; add your CGPA in the Builder.`)
      } else if (cgpaNum >= opts.minCGPA) {
        educationNotes.push(`Meets listed CGPA requirement (${cgpaNum} ≥ ${opts.minCGPA}).`)
      } else {
        educationNotes.push(`Listed CGPA (${cgpaNum}) is below job minimum (${opts.minCGPA}).`)
      }
    }
    if (opts.allowedGradYears && opts.allowedGradYears.length > 0) {
      const gy = Number(primaryEdu.graduationYear)
      if (!gy) {
        educationNotes.push(`Eligible graduation years: ${opts.allowedGradYears.join(", ")}. Add your graduation year.`)
      } else if (opts.allowedGradYears.includes(gy)) {
        educationNotes.push(`Graduation year ${gy} matches listed cohort.`)
      } else {
        educationNotes.push(`Graduation year ${gy} is outside listed cohort (${opts.allowedGradYears.join(", ")}).`)
      }
    }
    if (opts.allowedBranches && opts.allowedBranches.length > 0) {
      const degLower = primaryEdu.degree.toLowerCase()
      const hit = opts.allowedBranches.some((b) => degLower.includes(b.toLowerCase()))
      educationNotes.push(
        hit
          ? "Your degree/branch matches the listed branch criteria."
          : `Listed eligible branches: ${opts.allowedBranches.join(", ")}.`,
      )
    }
  }

  const relevancePct =
    targetTerms.length > 0 ? Math.round((matchedSkills.length / targetTerms.length) * 100) : null

  const summary =
    targetTerms.length === 0
      ? "Paste a fuller job description or pick a job with required skills to evaluate keyword overlap."
      : `${matchedSkills.length} of ${targetTerms.length} identified skills/keywords appear in your resume. Review missing terms and add only the ones you genuinely have.`

  return {
    matchedSkills,
    missingKeywords,
    relevantProjects,
    educationNotes,
    relevancePct,
    summary,
  }
}

export interface LocalCompletenessReport {
  contactScore: number
  contactMissing: string[]
  educationComplete: boolean
  skillsCount: number
  projectsWithTech: number
  projectsWithLinks: number
  experienceCount: number
  missingSections: string[]
  formattingChecks: string[]
  overallPct: number
}

export function evaluateBuilderCompleteness(data: ResumeData): LocalCompletenessReport {
  const contactMissing: string[] = []
  if (!data.personal.name.trim()) contactMissing.push("Full name")
  if (!data.personal.email.trim()) contactMissing.push("Email")
  if (!data.personal.phone.trim()) contactMissing.push("Phone")
  if (!data.personal.location.trim()) contactMissing.push("Location")
  const contactScore = Math.round(((4 - contactMissing.length) / 4) * 100)

  const edu = data.education[0]
  const educationComplete = Boolean(edu && edu.degree.trim() && edu.institution.trim() && edu.graduationYear.trim())

  const skillsCount = data.skills.length
  const projectsWithTech = data.projects.filter((p) => p.technologies.trim()).length
  const projectsWithLinks = data.projects.filter((p) => p.githubUrl.trim()).length
  const experienceCount = data.experience.length

  const missingSections: string[] = []
  if (!data.summary.trim()) missingSections.push("Professional Summary")
  if (!educationComplete) missingSections.push("Complete Education")
  if (skillsCount === 0) missingSections.push("Technical Skills")
  if (data.projects.length === 0) missingSections.push("Projects")
  if (experienceCount === 0) missingSections.push("Experience / Internships")
  if (data.certifications.length === 0) missingSections.push("Certifications")
  if (data.achievements.length === 0) missingSections.push("Achievements")

  const formattingChecks: string[] = []
  if (data.summary.trim().length > 450) {
    formattingChecks.push("Professional summary is over 450 characters — tighten to 2–3 crisp lines.")
  }
  const vagueProjects = data.projects.filter((p) => p.description.trim().length < 40)
  if (vagueProjects.length > 0) {
    formattingChecks.push(`${vagueProjects.length} project description(s) are very short — explain what you built and the outcome.`)
  }
  if (data.projects.length > 0 && projectsWithLinks < data.projects.length) {
    formattingChecks.push("Add GitHub or live demo links to your projects so recruiters can verify your work.")
  }
  if (data.personal.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.personal.email.trim())) {
    formattingChecks.push("Email address format looks invalid.")
  }

  let pts = 0
  if (contactScore === 100) pts += 20
  else pts += Math.round((contactScore / 100) * 20)
  if (data.summary.trim()) pts += 10
  if (educationComplete) pts += 15
  if (skillsCount >= 5) pts += 15
  else pts += skillsCount * 3
  if (data.projects.length >= 2) pts += 20
  else pts += data.projects.length * 10
  if (experienceCount > 0) pts += 10
  if (data.certifications.length > 0 || data.achievements.length > 0) pts += 10

  return {
    contactScore,
    contactMissing,
    educationComplete,
    skillsCount,
    projectsWithTech,
    projectsWithLinks,
    experienceCount,
    missingSections,
    formattingChecks,
    overallPct: Math.min(100, pts),
  }
}
