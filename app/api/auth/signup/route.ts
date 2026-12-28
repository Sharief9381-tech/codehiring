import { NextResponse } from "next/server"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { Analytics, getVisitorInfo } from "@/backend/lib/analytics"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { sanitizeUser } from "@/backend/lib/auth"
import { getAppUrl } from "@/backend/lib/env"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { z } from "zod"
import type { UserRole } from "@/shared/types"

const BaseSchema = z.object({
  email:    z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name:     z.string().min(1, "Name is required"),
  role:     z.enum(["student", "college", "recruiter"]),
})

export async function POST(request: Request) {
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
      $or: [
        { verifiedExpires: { $gt: new Date() } },
        { verifiedExpires: { $exists: false } },
      ],
    })
    if (!otpRecord) {
      return NextResponse.json(
        { error: "Email not verified. Please complete the email verification step first." },
        { status: 400 },
      )
    }

    // ── Server-side password validation ────────────────────────────────────────
    const pwRules = [
      { test: (p: string) => p.length >= 8,          msg: "at least 8 characters" },
      { test: (p: string) => /[A-Z]/.test(p),         msg: "at least one uppercase letter" },
      { test: (p: string) => /[a-z]/.test(p),         msg: "at least one lowercase letter" },
      { test: (p: string) => /[0-9]/.test(p),         msg: "at least one number" },
      { test: (p: string) => /[^A-Za-z0-9]/.test(p), msg: "at least one special character (!@#$…)" },
    ]
    for (const r of pwRules) {
      if (!r.test(password)) {
        return NextResponse.json({ error: `Password must contain ${r.msg}.` }, { status: 400 })
      }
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
        return NextResponse.json(
          { error: "User with this email already exists" },
          { status: 400 }
        )
      }
    } catch (dbError) {
      console.error("Database error checking user:", dbError)
      return NextResponse.json(
        { error: "Database connection failed" },
        { status: 500 }
      )
    }

    // Build user data based on role
    let userData: Record<string, unknown> = {
      email,
      password,
      name,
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
    } catch (createError) {
      console.error("Error creating user:", createError)
      return NextResponse.json(
        { error: `Failed to create user: ${createError instanceof Error ? createError.message : 'Unknown error'}` },
        { status: 500 }
      )
    }

    try {
      const token = await createSession(user._id as string, role)

      cookieStore.set("session_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60,
        path: "/",
      })
      // Non-httpOnly role cookie — readable by Edge middleware for route protection
      cookieStore.set("session_role", role, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60,
        path: "/",
      })
    } catch (sessionError) {
      console.error("Error creating session:", sessionError)
      return NextResponse.json(
        { error: `Failed to create session: ${sessionError instanceof Error ? sessionError.message : 'Unknown error'}` },
        { status: 500 }
      )
    }

    // Strip sensitive fields from response
    const userWithoutPassword = sanitizeUser(user)

    const redirectTo = `/${role}/dashboard`

    // Seed welcome notification (non-blocking)
    import("@/backend/lib/models/notification").then(({ NotificationModel }) => {
      NotificationModel.seedWelcome(user._id?.toString() ?? "", user.name, role).catch(() => {})
    }).catch(() => {})

    // Send email verification with hashed single-use token (non-blocking)
    if (process.env.RESEND_API_KEY) {
      import("@/backend/lib/auth").then(({ generateToken }) => generateToken()).then(async (token) => {
        const { UserModel } = await import("@/backend/lib/models/user")
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000)
        await UserModel.update(user._id as string, {
          emailVerificationToken: null,
          emailVerificationTokenHash: hashSecretToken(token),
          emailVerificationExpires: expires,
        })
        const verifyUrl = `${getAppUrl()}/verify-email?token=${token}`
        fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "CodeHiring <onboarding@resend.dev>",
            to: [user.email],
            subject: "Verify your CodeHiring email",
            html: `<h2>Welcome to CodeHiring!</h2><p>Hi ${user.name}, verify your email: <a href="${verifyUrl}">Click here</a></p>`,
          }),
        }).catch(() => {})
      }).catch(() => {})
    }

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
