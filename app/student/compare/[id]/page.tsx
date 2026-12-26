"use client"

import { useParams } from "next/navigation"
import { ComparisonClient } from "@/frontend/components/student/comparison-client"

export default function ComparePage() {
  const params = useParams()
  const id = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : ""
  return (
    <div className="h-[calc(100vh-56px)] overflow-hidden w-full">
      <ComparisonClient studentId={id} />
    </div>
  )
}
