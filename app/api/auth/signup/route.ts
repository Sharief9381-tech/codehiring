import { NextResponse } from "next/server"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { Analytics, getVisitorInfo } from "@/backend/lib/analytics"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { safeLogError } from "@/backend/lib/token-security"
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  validateStrongPassword,
  getRoleSessionPolicy,
  buildCookieOptions,
} from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"
import { z } from "zod"
import type { UserRole } from "@/shared/types"

const BaseSchema = z.object({
  email:    z.string().email("Invalid email address").max(254),
  password: z.string().min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`).max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`),
  name:     z.string().trim().min(1, "Name is required").max(120),
  role:     z.enum(["student", "college", "recruiter"]),
})

export async function POST(request: Request) {
  const flagRes = requireFeatureEnabled("new_registrations")
  if (flagRes) return flagRes
  // Rate limit: 5 signups per 15 minutes per IP
  const ip = getIP(request)
  const rl = await rateLimitDistributed(ip, "signup", 5, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
    )
  }

  try {
    const dbAvailable = isDatabaseAvailable()

    if (!dbAvailable) {
      return NextResponse.json(
        { error: "Registration service temporarily unavailable." },
        { status: 503 },
      )
    }

    // Import database functions only when database is available
    const { createStudent, createCollege, createRecruiter, createSession, findUserByEmail } = await import("@/backend/lib/auth")
    const { cookies } = await import("next/headers")
    const cookieStore = await cookies()

    const body = await request.json()
    const { password, name, role, ...additionalData } = body
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : body.email

    // Basic Zod validation
    const baseCheck = BaseSchema.safeParse({ email, password, name, role })
    if (!baseCheck.success) {
      return NextResponse.json(
        { error: baseCheck.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }

    // ── Atomically verify and consume single-use OTP record ──────────────────
    const { getDatabase } = await import("@/backend/lib/database")
    const db = await getDatabase()
    const otpRecord = await db.collection("email_otps").findOneAndDelete({
      email,
      verified: true,
      verifiedExpires: { $gt: new Date() },
    })
    if (!otpRecord) {
      await logAuthEvent({ event: "signup_failed", outcome: "blocked", email, ip, role, reason: "otp_not_verified" })
      return NextResponse.json(
        { error: "Email not verified. Please complete the email verification step first." },
        { status: 400 },
      )
    }

    // ── Server-side password validation (NIST SP 800-63B / OWASP) ─────────────
    const pwError = validateStrongPassword(password)
    if (pwError) {
      await logAuthEvent({ event: "signup_failed", outcome: "failure", email, ip, role, reason: "weak_password" })
      return NextResponse.json({ error: pwError }, { status: 400 })
    }

    const validRoles: UserRole[] = ["student", "college", "recruiter"]
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: "Invalid role" },
        { status: 400 }
      )
    }

    // Check if user already exists
    try {
      const existingUser = await findUserByEmail(email)
      if (existingUser) {
        await logAuthEvent({ event: "signup_failed", outcome: "blocked", email, ip, role, reason: "duplicate_email" })
        return NextResponse.json(
          { error: "User with this email already exists" },
          { status: 409 }
        )
      }
    } catch (dbError) {
      safeLogError("signup:check-existing", dbError)
      return NextResponse.json(
        { error: "Database connection failed" },
        { status: 500 }
      )
    }

    // Build user data based on role.
    // Email ownership is verified by the consumed OTP above; institutional/company
    // identity verification remains strictly "pending" for college/recruiter roles.
    let userData: Record<string, unknown> = {
      email,
      password,
      name: baseCheck.data.name,
      emailVerified: true,
      ...(role === "college" || role === "recruiter" ? { verificationStatus: "pending" } : {}),
    }

    let user: any

    try {
      if (role === "student") {
        // ── Server-side college code resolution ──────────────────────
        // NEVER trust the raw client value — always re-resolve canonically.
        const rawCode = (additionalData.collegeCode || "").trim()
        let resolvedCode = ""
        let resolvedCollegeName = additionalData.collegeName || rawCode

        if (rawCode) {
          const { resolveCollegeCode, normalizeCode, invalidateCollegeCache } = await import("@/backend/lib/colleges")
          const doc = await resolveCollegeCode(rawCode)

          if (doc) {
            // Resolved to a verified (or pending) college — use canonical code
            resolvedCode = doc.code
            resolvedCollegeName = doc.name
          } else {
            // Code not found — create a pending college document
            const { getDatabase } = await import("@/backend/lib/database")
            const db2 = await getDatabase()
            const normalized = normalizeCode(rawCode)

            if (normalized) {
              // Check if the normalized code collides with a verified college
              const existing = await db2.collection("colleges").findOne({ code: normalized })
              if (existing && existing.status === "verified") {
                // Silently use the verified college
                resolvedCode = existing.code
                resolvedCollegeName = existing.name
              } else if (!existing) {
                // Create pending entry
                await db2.collection("colleges").insertOne({
                  code:      normalized,
                  name:      additionalData.collegeName?.trim() || normalized,
                  short:     additionalData.collegeName?.trim() || normalized,
                  aliases:   [],
                  status:    "pending",
                  createdAt: new Date(),
                })
                invalidateCollegeCache()
                resolvedCode = normalized
                resolvedCollegeName = additionalData.collegeName?.trim() || normalized
              } else {
                // Pending already exists — use it
                resolvedCode = existing.code
                resolvedCollegeName = existing.name
              }
            }
          }
        }

        if (!resolvedCode) {
          return NextResponse.json({ error: "Please select or enter a valid college code." }, { status: 400 })
        }

        userData = {
          ...userData,
          role: "student",
          collegeCode: resolvedCode,
          collegeName: resolvedCollegeName,
          rollNumber: additionalData.rollNumber || "",
          graduationYear: parseInt(additionalData.graduationYear) || new Date().getFullYear() + 4,
          branch: additionalData.branch || "",
          linkedPlatforms: {},
          stats: {
            totalProblems: 0, easyProblems: 0, mediumProblems: 0,
            hardProblems: 0, githubContributions: 0, contestsParticipated: 0, rating: 0,
          },
          skills: [],
          isOpenToWork: true,
        }
        user = await createStudent(userData as any)

        // Auto-register college in users collection if not present (legacy behaviour)
        if (resolvedCode) {
          try {
            const { getDatabase } = await import("@/backend/lib/database")
            const db = await getDatabase()
            const existingCollege = await db.collection("users").findOne({ role: "college", collegeCode: resolvedCode })
            if (!existingCollege) {
              await db.collection("users").insertOne({
                name: resolvedCollegeName,
                email: `auto-${resolvedCode.toLowerCase()}@CodeHiring.internal`,
                password: "",
                role: "college",
                collegeName: resolvedCollegeName,
                collegeCode: resolvedCode,
                location: "",
                website: null,
                departments: [],
                totalStudents: 1,
                placementOfficerName: null,
                isAutoCreated: true,
                createdAt: new Date(),
                updatedAt: new Date(),
              })
            } else {
              await db.collection("users").updateOne(
                { role: "college", collegeCode: resolvedCode },
                { $inc: { totalStudents: 1 }, $set: { updatedAt: new Date() } }
              )
            }
          } catch (collegeErr) {
            console.error("College auto-register error (non-fatal):", collegeErr)
          }
        }
      } else if (role === "college") {
        const rawDepts = Array.isArray(additionalData.departments)
          ? additionalData.departments
          : Array.isArray(additionalData.branches)
            ? additionalData.branches
            : []
        const seenDept = new Set<string>()
        const departments: string[] = []
        for (const d of rawDepts) {
          const val = String(d ?? "").trim().replace(/\s+/g, " ")
          if (!val || seenDept.has(val.toLowerCase())) continue
          seenDept.add(val.toLowerCase())
          departments.push(val)
        }
        const collegeCodeUpper = String(additionalData.collegeCode || "").trim().toUpperCase()
        userData = {
          ...userData,
          role: "college",
          name: additionalData.collegeName || name,
          collegeName: additionalData.collegeName || name,
          collegeCode: collegeCodeUpper,
          location: additionalData.location || "",
          website: additionalData.website || "",
          placementOfficerName: name,
          placementOfficerEmail: email,
          totalStudents: 0,
          departments,
        }
        user = await createCollege(userData as any)

        // Seed initial academic-year branch catalog on college registration
        if (collegeCodeUpper && departments.length > 0) {
          try {
            const { getDatabase } = await import("@/backend/lib/database")
            const db = await getDatabase()
            const now = new Date()
            const startY = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
            const academicYear = `${startY}-${String((startY + 1) % 100).padStart(2, "0")}`
            await db.collection("college_branches").updateOne(
              { collegeCode: collegeCodeUpper, academicYear },
              {
                $set: {
                  collegeCode: collegeCodeUpper,
                  collegeName: additionalData.collegeName || name,
                  academicYear,
                  branches: departments,
                  updatedBy: user._id?.toString() ?? "",
                  updatedAt: now,
                },
                $setOnInsert: { createdAt: now },
              },
              { upsert: true },
            )
          } catch (branchErr) {
            console.error("Initial college_branches save error (non-fatal):", branchErr)
          }
        }
      } else if (role === "recruiter") {
        userData = {
          ...userData,
          role: "recruiter",
          companyName: additionalData.companyName || "",
          companyWebsite: additionalData.companyWebsite || "",
          companySize: additionalData.companySize || "",
          industry: additionalData.industry || "",
          designation: additionalData.designation || "",
          hiringFor: additionalData.hiringFor || [],
          preferredSkills: additionalData.preferredSkills || [],
        }
        user = await createRecruiter(userData as any)
      }
    } catch (createError: any) {
      if (createError?.code === 11000) {
        await logAuthEvent({ event: "signup_failed", outcome: "blocked", email, ip, role, reason: "duplicate_email_race" })
        return NextResponse.json({ error: "User with this email already exists" }, { status: 409 })
      }
      safeLogError("signup:create-user", createError)
      await logAuthEvent({ event: "signup_failed", outcome: "failure", email, ip, role, reason: "create_user_error" })
      return NextResponse.json(
        { error: "Failed to create account. Please try again." },
        { status: 500 }
      )
    }

    try {
      const token = await createSession(user._id as string, role)
      const sessionMaxAgeSec = Math.floor(getRoleSessionPolicy(role).maxAgeMs / 1000)

      cookieStore.set("session_token", token, buildCookieOptions(request, sessionMaxAgeSec, true))
      // Non-httpOnly role cookie — readable by Edge middleware for route protection
      cookieStore.set("session_role", role, buildCookieOptions(request, sessionMaxAgeSec, false))
    } catch (sessionError) {
      safeLogError("signup:create-session", sessionError)
      return NextResponse.json(
        { error: "Account created, but failed to start session. Please sign in." },
        { status: 500 }
      )
    }

    await logAuthEvent({
      event: "signup_success",
      outcome: "success",
      userId: user._id?.toString() ?? null,
      role,
      email,
      ip,
    })

    // Strip sensitive fields from response
    const userWithoutPassword = sanitizeUser(user)

    const redirectTo = `/${role}/dashboard`

    // Seed welcome notification (non-blocking)
    import("@/backend/lib/models/notification").then(({ NotificationModel }) => {
      NotificationModel.seedWelcome(user._id?.toString() ?? "", user.name, role).catch(() => {})
    }).catch(() => {})

    // Track signup event (without PII in analytics metadata)
    const visitorInfo = getVisitorInfo(request)
    await Analytics.track({
      type: "user_signup",
      userId: user._id?.toString(),
      userRole: role,
      metadata: {
        collegeCode: role === "student" ? additionalData.collegeCode : undefined,
      },
    }, visitorInfo)

    return NextResponse.json({
      success: true,
      user: userWithoutPassword,
      redirectTo,
    })
  } catch (error) {
    safeLogError("signup", error)
    return NextResponse.json({ error: "Signup failed. Please try again." }, { status: 500 })
  }
}
