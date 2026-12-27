import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeDocument } from "@/backend/lib/serialize"
import { ResumeClient } from "./resume-client"

export const dynamic = "force-dynamic"

export default async function ResumePage({
  searchParams,
}: {
  searchParams: Promise<{ analyze?: string }>
}) {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  const dbDoc = await UserModel.findById(user._id as string)
  const doc = dbDoc ?? user

  const { password, ...safe } = doc as any

  // Don't send base64 payload - only metadata
  if (safe.resumeFile?.dataUri) {
    const { dataUri: _omit, ...fileMeta } = safe.resumeFile
    safe.resumeFile = fileMeta
  }

  const sp = await searchParams
  const autoAnalyze = sp?.analyze === "1"

  return <ResumeClient student={serializeDocument(safe)} autoAnalyze={autoAnalyze} />
}
