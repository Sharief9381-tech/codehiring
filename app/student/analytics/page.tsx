import { redirect } from "next/navigation"
import { AnalyticsDashboard } from "@/frontend/components/student/analytics-dashboard"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { serializeUser } from "@/backend/lib/serialize"

export const dynamic = 'force-dynamic'

export default async function AnalyticsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")

  const dbStudent = await UserModel.findById(user._id as string)
  const student = dbStudent ?? user

  return (
    <div className="flex-1 min-h-screen bg-zinc-50/70 dark:bg-[#0B0B10] p-4 md:p-6 lg:p-8 w-full overflow-y-auto">
      <AnalyticsDashboard student={serializeUser(student) as any} />
    </div>
  )
}
