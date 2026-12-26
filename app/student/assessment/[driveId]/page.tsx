import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { StudentAssessmentClient } from "@/frontend/components/student/assessment-client"

export const dynamic = "force-dynamic"

export default async function StudentAssessmentPage({ params }: { params: Promise<{ driveId: string }> }) {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")
  const { driveId } = await params
  return <StudentAssessmentClient driveId={driveId} />
}
