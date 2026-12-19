"use client"

import { useParams } from "next/navigation"
import { ComparisonClient } from "@/components/student/comparison-client"

export default function ComparePage() {
  const params = useParams()
  const id = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : ""
  return (
    <div className="flex-1 p-4 md:p-6 w-full overflow-y-auto">
      <ComparisonClient studentId={id} />
    </div>
  )
}
