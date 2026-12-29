import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { StudentOffersClient } from "@/frontend/components/student/offers-client"

export const dynamic = "force-dynamic"

export default async function StudentOffersPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "student") redirect("/login")
  return <StudentOffersClient />
}
