import { TalentSearch } from "@/frontend/components/recruiter/talent-search"
import { Suspense } from "react"
import Loading from "./loading"

export const dynamic = "force-dynamic"

export default async function SearchPage() {
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <Suspense fallback={<Loading />}>
        <TalentSearch />
      </Suspense>
    </div>
  )
}
