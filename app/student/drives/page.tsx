import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"

export const dynamic = "force-dynamic"

export default async function StudentDrivesPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")
  redirect("/student/jobs")
}
