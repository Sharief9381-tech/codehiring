import { ComparisonClient } from "@/components/student/comparison-client"
import { DashboardHeader } from "@/components/dashboard/header"

export const dynamic = "force-dynamic"

export default async function StudentComparisonPage({
  params,
}: {
  params: Promise<{ studentId: string }>
}) {
  const { studentId } = await params
  return (
    <div className="flex min-h-screen flex-col">
      <DashboardHeader title="Student Comparison" description="Compare coding profiles, platforms and progress side by side" />
      <div className="mx-auto w-full max-w-screen-2xl flex-1 p-4 md:p-6">
        <ComparisonClient studentId={studentId} />
      </div>
    </div>
  )
}
