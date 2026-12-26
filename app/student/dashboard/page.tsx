import { redirect } from "next/navigation"
import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { DashboardClient } from "@/frontend/components/student/dashboard-client"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeUser } from "@/backend/lib/serialize"

export const dynamic = 'force-dynamic'

export default async function StudentDashboard() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  // Fetch fresh student data from DB (fall back to demo student while login is removed)
  const dbStudent = await UserModel.findById(user._id as string)
  const student = dbStudent ?? user

  return (
    <div className="flex flex-col min-h-screen">
      <DashboardHeader
        title="Dashboard"
        description="Track your coding progress across all platforms"
      />
      <div className="flex-1 space-y-6 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
        <DashboardClient student={serializeUser(student) as any} />
      </div>
    </div>
  )
}
