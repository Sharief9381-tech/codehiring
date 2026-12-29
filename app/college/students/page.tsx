"use client"

import { useState } from "react"
import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { StudentsTable } from "@/frontend/components/college/students-table"
import { CollegeLeaderboard } from "@/frontend/components/college/college-leaderboard"
import { StudentImportPanel } from "@/frontend/components/college/student-import-panel"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
import { GraduationCap, Trophy, Upload } from "lucide-react"

export default function StudentsPage() {
  const [tab, setTab] = useState("list")
  return (
    <div className="flex flex-col min-w-0">
      <DashboardHeader
        title="Students"
        description="Manage verified students, rankings, and bulk CSV onboarding"
      />
      <div className="flex-1 min-w-0 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-4">
        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <TabsList className="h-auto min-h-9 flex-wrap max-w-full justify-start">
            <TabsTrigger value="list" className="gap-2 text-sm">
              <GraduationCap className="h-4 w-4" aria-hidden="true" /> All Students
            </TabsTrigger>
            <TabsTrigger value="leaderboard" className="gap-2 text-sm">
              <Trophy className="h-4 w-4" aria-hidden="true" /> Leaderboard
            </TabsTrigger>
            <TabsTrigger value="import" className="gap-2 text-sm">
              <Upload className="h-4 w-4" aria-hidden="true" /> Import Students
            </TabsTrigger>
          </TabsList>
          <TabsContent value="list" className="mt-4">
            <StudentsTable />
          </TabsContent>
          <TabsContent value="leaderboard" className="mt-4">
            <CollegeLeaderboard />
          </TabsContent>
          <TabsContent value="import" className="mt-4">
            <StudentImportPanel />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
