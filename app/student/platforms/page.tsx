import { redirect } from "next/navigation"
import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { PlatformsPageClient } from "@/frontend/components/student/platforms-page-client"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeUser } from "@/backend/lib/serialize"

export const dynamic = 'force-dynamic'

export default async function PlatformsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  const dbStudent = await UserModel.findById(user._id as string)
  const student = dbStudent ?? user

  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="Platforms"
        description="Manage and sync your connected coding platforms"
        backLink={{ href: "/student/dashboard", label: "Back to Dashboard" }}
      />
      <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
        <PlatformsPageClient student={serializeUser(student)} />
      </div>
    </div>
  )
}
