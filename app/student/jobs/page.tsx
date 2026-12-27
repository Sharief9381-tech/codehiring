import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeUser } from "@/backend/lib/serialize"
import { JobsApplicationsClient } from "@/frontend/components/student/jobs-applications-client"

export const dynamic = "force-dynamic"

export default async function JobsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  const dbStudent = await UserModel.findById(user._id as string)
  const student = dbStudent ?? user

  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <JobsApplicationsClient student={serializeUser(student)} />
    </div>
  )
}
