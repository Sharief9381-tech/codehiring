import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { RecruiterOffersClient } from "@/frontend/components/recruiter/offers-client"

export const dynamic = "force-dynamic"

export default async function RecruiterOffersPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")
  return <RecruiterOffersClient />
}
