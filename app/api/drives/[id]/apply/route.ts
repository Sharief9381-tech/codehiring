/**
 * POST /api/drives/[id]/apply - Step 5: Candidate applies to drive
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import {
  sanitizeIdempotencyKey,
  beginIdempotentOperation,
  completeIdempotentOperation,
} from "@/backend/lib/idempotency"
import { DriveModel } from "@/backend/lib/models/drive"
import { UserModel } from "@/backend/lib/models/user"
import { NotificationModel } from "@/backend/lib/models/notification"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { computeSolvedMetrics, isOpportunityExpired } from "@/shared/student-metrics"

function getStats(student: any) {
  const solved = computeSolvedMetrics(student?.linkedPlatforms)
  let highestRating = 0
  Object.entries(student.linkedPlatforms || {}).forEach(([pid, data]: [string, any]) => {
    if (!data?.stats || pid === "github") return
    const s = data.stats
    const r = Math.max(s.rating || 0, s.currentRating || 0, s.highestRating || 0)
    if (r > highestRating) highestRating = r
  })
  return { totalProblems: solved.totalReportedProblems ?? 0, highestRating }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { userId, response } = await requireRole(["student"])
    if (response) return response

    const applyPolicy = getRateLimitPolicy("job_apply")
    const rl = await rateLimitDistributed(userId, "drive-apply", applyPolicy.limit, applyPolicy.windowMs, {
      failClosed: applyPolicy.failClosed,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Service temporarily unavailable." : "Too many application requests. Please slow down." },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      )
    }

    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!["active", "assessment", "applications_open"].includes(drive.status)) {
      return NextResponse.json({ error: "Application closed for this drive.", closed: true }, { status: 400 })
    }

    // Timezone-safe end-of-day deadline check
    if (isOpportunityExpired(drive.applicationDeadline, drive.status)) {
      return NextResponse.json(
        { error: "Application closed — the application deadline has passed.", closed: true },
        { status: 400 },
      )
    }

    // Check already applied
    const alreadyApplied = drive.applicants?.some((a) => a.studentId === userId)
    if (alreadyApplied) return NextResponse.json({ error: "Already applied", alreadyApplied: true }, { status: 400 })

    const student = (await UserModel.findById(userId)) as any
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 })

    // Enforce college scoping for campus-restricted drives server-side
    const allowedCollegeCodes: string[] = Array.isArray((drive as any)?.eligibility?.collegeCodes)
      ? (drive as any).eligibility.collegeCodes.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean)
      : []
    const studentCollegeCode = String(student.collegeCode || "").trim().toUpperCase()
    if (allowedCollegeCodes.length > 0 && (!studentCollegeCode || !allowedCollegeCodes.includes(studentCollegeCode))) {
      return NextResponse.json(
        { error: "This campus drive is restricted to students of participating institutions." },
        { status: 403 },
      )
    }

    const body = await req.json().catch(() => ({}))
    const idemKey = sanitizeIdempotencyKey(req.headers.get("idempotency-key"))
    let idemRecordId: string | undefined
    if (idemKey) {
      const idem = await beginIdempotentOperation({
        actorId: userId,
        operation: `drive_apply:${id}`,
        key: idemKey,
        payload: { driveId: id, phone: body?.phone ?? "", rollNumber: body?.rollNumber ?? "", resumeUrl: body?.resumeUrl ?? "" },
      })
      if (idem.conflict) {
        return NextResponse.json({ error: "Idempotency key already used with a different request." }, { status: 409 })
      }
      if (!idem.proceed) {
        return NextResponse.json(idem.cachedBody ?? { success: true }, { status: idem.cachedStatus ?? 200 })
      }
      idemRecordId = idem.recordId
    }
    const phone = String(body?.phone ?? student.phone ?? "").trim()
    const rollNumber = String(body?.rollNumber ?? student.rollNumber ?? "").trim().toUpperCase()
    const branch = String(body?.branch ?? student.branch ?? "").trim()
    const graduationYear = Number(body?.graduationYear ?? student.graduationYear ?? 0) || null
    const rawCgpa = body?.cgpa !== undefined && body?.cgpa !== "" ? Number(body.cgpa) : typeof student.cgpa === "number" ? student.cgpa : null
    const cgpa = rawCgpa !== null && Number.isFinite(rawCgpa) ? rawCgpa : null
    const coverNote = String(body?.coverNote ?? "").trim().slice(0, 600)

    const bodyResumeUrl = String(body?.resumeUrl ?? "").trim()
    const profileResumeUrl = String(student.resumeUrl ?? "").trim()
    const chosenResumeUrl =
      bodyResumeUrl && /^https?:\/\//i.test(bodyResumeUrl)
        ? bodyResumeUrl
        : profileResumeUrl && /^https?:\/\//i.test(profileResumeUrl)
          ? profileResumeUrl
          : ""
    const hasUploadedResume = Boolean(student.resumeFile?.dataUri)
    const resumeRequired = drive.requiresResume !== false

    const missing: string[] = []
    if (!phone) missing.push("Phone number")
    if (!rollNumber) missing.push("Roll / Enrollment number")
    if (!branch) missing.push("Branch")
    if (!graduationYear) missing.push("Graduation year")
    if (cgpa === null || cgpa < 0 || cgpa > 10) missing.push("Valid CGPA (0–10)")
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Please complete required details before applying: ${missing.join(", ")}.`, missingFields: missing },
        { status: 400 },
      )
    }

    if (resumeRequired && !hasUploadedResume && !chosenResumeUrl) {
      return NextResponse.json(
        {
          error: "A resume is required to apply for this drive. Upload one in Resume Studio or provide a valid resume link.",
          missingResume: true,
        },
        { status: 400 },
      )
    }

    // Persist newly supplied contact/academic fields back to the student profile
    const profileUpdates: Record<string, any> = {}
    if (!student.phone && phone) profileUpdates.phone = phone
    if (!student.rollNumber && rollNumber) profileUpdates.rollNumber = rollNumber
    if (!student.branch && branch) profileUpdates.branch = branch
    if (student.cgpa == null && cgpa !== null) profileUpdates.cgpa = cgpa
    if (!student.resumeUrl && chosenResumeUrl) profileUpdates.resumeUrl = chosenResumeUrl
    if (Object.keys(profileUpdates).length > 0) {
      await UserModel.update(userId, profileUpdates).catch(() => {})
    }

    const { totalProblems, highestRating } = getStats(student)

    await DriveModel.addApplicant(id, {
      studentId: userId,
      name: student.name,
      email: student.email,
      phone,
      rollNumber,
      college: student.collegeCode || student.collegeName || "",
      branch,
      graduationYear: graduationYear ?? undefined,
      cgpa: cgpa ?? undefined,
      resumeUrl: chosenResumeUrl || undefined,
      resumeFileName: student.resumeFile?.fileName || undefined,
      coverNote: coverNote || undefined,
      skills: student.skills || [],
      totalProblems,
      highestRating,
      appliedAt: new Date(),
      status: "applied",
    })

    // Notify student confirmation & drive owner (college/recruiter)
    try {
      const items: any[] = [
        {
          userId,
          type: "application",
          title: `Applied: ${drive.title}`,
          message: `Your application for ${drive.title} at ${drive.companyName} was submitted.`,
          href: "/student/jobs",
        },
      ]
      if (drive.recruiterId) {
        items.push({
          userId: String(drive.recruiterId),
          type: "application",
          title: `New drive applicant: ${drive.title}`,
          message: `${student.name} (${branch}, ${graduationYear}) applied for ${drive.title}.`,
          href: drive.postedByRole === "college" ? "/college/drives" : `/recruiter/drives/${id}`,
        })
      }
      await NotificationModel.createMany(items)
    } catch (notifyErr) {
      console.error("Drive apply notification error:", notifyErr)
    }

    const okBody = { success: true, message: "Application submitted successfully" }
    await completeIdempotentOperation(idemRecordId, 200, okBody)
    return NextResponse.json(okBody)
  } catch (err) {
    console.error("Drive apply error:", err)
    return NextResponse.json({ error: "Failed to apply" }, { status: 500 })
  }
}
