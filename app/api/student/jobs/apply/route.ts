/**
 * POST /api/student/jobs/apply
 * Records a student's application against a job.
 * Stores applicant details in the job document and increments the counter.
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
import { UserModel } from "@/backend/lib/models/user"
import { NotificationModel } from "@/backend/lib/models/notification"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ObjectId } from "mongodb"
import { computeSolvedMetrics, isOpportunityExpired } from "@/shared/student-metrics"

function getStudentStats(student: any) {
  const solved = computeSolvedMetrics(student?.linkedPlatforms)
  let highestRating = 0
  Object.entries(student.linkedPlatforms || {}).forEach(([pid, data]: [string, any]) => {
    if (!data?.stats || pid === "github") return
    const s = data.stats
    const r = Math.max(s.rating || 0, s.currentRating || 0, s.highestRating || 0, s.contestRating || 0)
    if (r > highestRating) highestRating = r
  })
  return {
    totalProblems: solved.totalReportedProblems ?? 0,
    highestRating,
    githubContributions: solved.githubContributions ?? 0,
  }
}

export async function POST(request: Request) {
  try {
    const { user: user, userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const applyPolicy = getRateLimitPolicy("job_apply")
    const rl = await rateLimitDistributed(userId, "job-apply", applyPolicy.limit, applyPolicy.windowMs, {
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

    const { jobId } = await request.json()
    if (!jobId || typeof jobId !== "string" || !ObjectId.isValid(jobId)) {
      return NextResponse.json({ error: "Valid jobId required" }, { status: 400 })
    }

    const idemKey = sanitizeIdempotencyKey(request.headers.get("idempotency-key"))
    let idemRecordId: string | undefined
    if (idemKey) {
      const idem = await beginIdempotentOperation({
        actorId: userId,
        operation: "job_apply",
        key: idemKey,
        payload: { jobId },
      })
      if (idem.conflict) {
        return NextResponse.json({ error: "Idempotency key already used with a different request." }, { status: 409 })
      }
      if (!idem.proceed) {
        return NextResponse.json(idem.cachedBody ?? { success: true }, { status: idem.cachedStatus ?? 200 })
      }
      idemRecordId = idem.recordId
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "DB unavailable" }, { status: 503 })
    }

    const db = await getDatabase()

    // Check job exists and is active
    const job = await db.collection("jobs").findOne({ _id: new ObjectId(jobId), status: "active" })
    if (!job) return NextResponse.json({ error: "Application closed — job not found or no longer active." }, { status: 404 })

    // Enforce application deadline server-side (timezone-safe end-of-day comparison)
    if (isOpportunityExpired(job.deadline, job.status)) {
      return NextResponse.json(
        { error: "Application closed — the application deadline for this role has passed.", closed: true },
        { status: 400 },
      )
    }

    // Check already applied
    const alreadyApplied = (job.applicants ?? []).some(
      (a: any) => a.studentId === user._id?.toString()
    )
    if (alreadyApplied) {
      return NextResponse.json({ error: "Already applied", alreadyApplied: true }, { status: 400 })
    }

    // Get student details
    const student = await UserModel.findById(user._id as string)
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 })

    // Enforce college scoping on application submission
    const studentCollegeCode = String((student as any).collegeCode || "").trim().toUpperCase()
    const jobCollegeCode = String(job.collegeCode || "").trim().toUpperCase()
    if (job.postedByRole === "college" && jobCollegeCode && studentCollegeCode !== jobCollegeCode) {
      return NextResponse.json({ error: "This on-campus job is restricted to students of that college." }, { status: 403 })
    }
    const allowedColleges: string[] = Array.isArray(job.allowedCollegeCodes)
      ? job.allowedCollegeCodes.map((c: string) => String(c).trim().toUpperCase()).filter(Boolean)
      : []
    if (allowedColleges.length > 0 && (!studentCollegeCode || !allowedColleges.includes(studentCollegeCode))) {
      return NextResponse.json({ error: "This job is restricted to selected partner colleges." }, { status: 403 })
    }

    const stats = getStudentStats(student)
    const platforms = Object.keys((student as any).linkedPlatforms || {}).filter(
      k => (student as any).linkedPlatforms[k]
    )

    const applicant = {
      studentId: user._id?.toString(),
      name: student.name,
      email: student.email,
      college: (student as any).collegeCode || "",
      branch: (student as any).branch || "",
      graduationYear: (student as any).graduationYear || null,
      skills: (student as any).skills || [],
      platforms,
      totalProblems: stats.totalProblems,
      highestRating: stats.highestRating,
      githubContributions: stats.githubContributions,
      linkedinUrl: (student as any).linkedinUrl || null,
      isGraduate: !!(student as any).isGraduate,
      appliedAt: new Date(),
      status: "applied", // applied | shortlisted | rejected | hired
    }

    // Atomic duplicate-application guard prevents race conditions under concurrent submits
    const studentId = user._id?.toString()
    const updateRes = await db.collection("jobs").updateOne(
      {
        _id: new ObjectId(jobId),
        status: "active",
        "applicants.studentId": { $ne: studentId },
      },
      {
        $push: { applicants: applicant } as any,
        $inc: { applications: 1 },
        $set: { updatedAt: new Date() },
      }
    )

    if (updateRes.matchedCount === 0) {
      return NextResponse.json({ error: "Already applied or job closed", alreadyApplied: true }, { status: 400 })
    }

    // Notify both student (confirmation) and recruiter (new applicant)
    try {
      const items = [
        {
          userId: String(studentId),
          type: "application" as const,
          title: `Application submitted: ${job.title}`,
          message: `Your application to ${job.companyName || "the recruiter"} has been received.`,
          href: "/student/jobs",
        },
      ]
      if (job.recruiterId) {
        items.push({
          userId: String(job.recruiterId),
          type: "application" as const,
          title: `New application: ${job.title}`,
          message: `${student.name} applied for ${job.title}.`,
          href: "/recruiter/pipeline",
        })
      }
      await NotificationModel.createMany(items)
    } catch (notifyErr) {
      console.error("Apply notification error:", notifyErr)
    }

    const okBody = { success: true, message: "Application submitted successfully" }
    await completeIdempotentOperation(idemRecordId, 200, okBody)
    return NextResponse.json(okBody)
  } catch (error) {
    console.error("Apply error:", error)
    return NextResponse.json({ error: "Failed to submit application" }, { status: 500 })
  }
}
