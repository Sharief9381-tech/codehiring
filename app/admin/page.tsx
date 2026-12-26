import { getCurrentUser } from "@/backend/lib/auth"
import { serializeUser } from "@/backend/lib/serialize"
import { redirect } from "next/navigation"
import { AdminShell } from "@/frontend/components/admin/admin-shell"

export const dynamic = "force-dynamic"

export default async function AdminPage() {
  const user = await getCurrentUser()
  if (!user || (user.role !== "admin" && user.email !== "sharief9381@gmail.com")) {
    redirect("/login")
  }
  return <AdminShell user={serializeUser(user)} />
}
