"use client"

import { useState } from "react"
import { AdminSidebar } from "@/frontend/components/admin/admin-sidebar"
import { AdminDashboard } from "@/frontend/components/admin/admin-dashboard"
import { AdminBlog } from "@/frontend/components/admin/admin-blog"
import { AdminPYQ } from "@/frontend/components/admin/admin-pyq"

export function AdminShell({ user }: { user: any }) {
  const [activeTab, setActiveTab] = useState("overview")

  return (
    <>
      <AdminSidebar user={user} activeTab={activeTab} onTabChange={setActiveTab} />
      <div className="max-w-screen-xl mx-auto px-4 py-6">
        {activeTab === "blog" ? <AdminBlog />
         : activeTab === "pyq" ? <AdminPYQ />
         : <AdminDashboard />}
      </div>
    </>
  )
}
