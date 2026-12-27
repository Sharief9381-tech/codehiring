import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { InterviewsClient } from "@/frontend/components/recruiter/interviews-client"

export const dynamic = "force-dynamic"

export default async function RecruiterInterviewsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <InterviewsClient />
    </div>
  )
}
