import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default function StudentApplicationsPage() {
  redirect("/student/jobs#applications")
}
