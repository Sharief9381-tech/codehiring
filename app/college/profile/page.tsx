import { CollegeProfileClient } from "@/frontend/components/college/college-profile-client"

export const dynamic = "force-dynamic"

export default function CollegeProfilePage() {
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-xl mx-auto w-full">
      <CollegeProfileClient />
    </div>
  )
}
