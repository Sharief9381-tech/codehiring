import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeDocument } from "@/backend/lib/serialize"
import { ProfileClient } from "./profile-client"

export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  // Fetch full document - all fields including bio, phone, location, etc.
  const dbStudent = await UserModel.findById(user._id as string)
  const student = dbStudent ?? user

  // Strip only the password, serialize everything else (ObjectIds, Dates -> strings)
  const { password, ...safe } = student as any

  // Don't send the heavy base64 payload to the client - only metadata
  if (safe.resumeFile?.dataUri) {
    const { dataUri: _omit, ...fileMeta } = safe.resumeFile
    safe.resumeFile = fileMeta
  }

  return <ProfileClient initialUser={serializeDocument(safe)} />
}
