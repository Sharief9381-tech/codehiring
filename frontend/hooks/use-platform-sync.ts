"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import type { StudentProfile } from "@/shared/types"
import {
  countLinkedPlatforms,
  createSyncLock,
  fetchFreshUser,
  removePlatformLocally,
  runSyncAndReload,
  selectUpdatedStudent,
  shouldAutoSyncPlatforms,
  type SyncSummary,
} from "./platform-sync-helpers"

interface UsePlatformSyncOptions {
  initialStudent: StudentProfile
  onStudentUpdate: (nextStudent: StudentProfile) => void
  onActivityRefresh?: (activity: unknown[]) => void
  onFallbackRefresh?: () => void
}

interface SyncPlatformsOptions {
  mode?: "hero" | "button"
}

export function usePlatformSync({
  initialStudent,
  onStudentUpdate,
  onActivityRefresh,
  onFallbackRefresh,
}: UsePlatformSyncOptions) {
  const [isUpdating, setIsUpdating] = useState(false)
  const [isAutoSyncing, setIsAutoSyncing] = useState(false)

  // Shared mutex ref prevents overlapping sync/add/unlink calls
  const lockRef = useRef(createSyncLock())
  const studentRef = useRef(initialStudent)

  const syncStudentRef = useCallback((next: StudentProfile) => {
    studentRef.current = next
  }, [])

  const applyStudent = useCallback(
    (next: StudentProfile) => {
      studentRef.current = next
      onStudentUpdate(next)
    },
    [onStudentUpdate],
  )

  const refreshActivity = useCallback(async () => {
    if (!onActivityRefresh) return
    try {
      const res = await fetch("/api/student/activity")
      const data = res.ok ? await res.json() : { activity: [] }
      onActivityRefresh(data.activity || [])
    } catch {
      // Keep existing activity feed if refresh fails
    }
  }, [onActivityRefresh])

  // Auto-sync once on mount if any linked platform is missing lastSync or older than 5 minutes
  useEffect(() => {
    const autoSync = async () => {
      const linked = initialStudent.linkedPlatforms || {}
      if (countLinkedPlatforms(linked) === 0) return
      if (!shouldAutoSyncPlatforms(linked)) return

      setIsAutoSyncing(true)
      try {
        const result = await runSyncAndReload<StudentProfile>({
          fetchImpl: fetch,
          lock: lockRef.current,
          currentStudent: studentRef.current,
          allowEmpty: false,
        })
        if (result.skipped) return
        if (result.updatedStudent) {
          applyStudent(result.updatedStudent)
          await refreshActivity()
        }
      } catch (error) {
        console.error("Error during auto-sync:", error)
      } finally {
        setIsAutoSyncing(false)
      }
    }

    const timeoutId = setTimeout(autoSync, 1000)
    return () => clearTimeout(timeoutId)
  }, [initialStudent, applyStudent, refreshActivity])

  const syncPlatforms = useCallback(
    async ({ mode = "button" }: SyncPlatformsOptions = {}) => {
      if (lockRef.current.isActive()) return

      setIsUpdating(true)
      try {
        const result = await runSyncAndReload<StudentProfile>({
          fetchImpl: fetch,
          lock: lockRef.current,
          currentStudent: studentRef.current,
          allowEmpty: false,
        })

        if (result.skipped) return

        if (result.syncOk) {
          if (mode === "hero") {
            toast.success("Stats synced!")
          } else if (result.summary) {
            const s: SyncSummary = result.summary
            toast.success(`Stats synced! ${s.successful}/${s.total} platforms updated`)
          } else {
            toast.success("Stats synced successfully!")
          }
          if (result.updatedStudent) {
            applyStudent(result.updatedStudent)
          }
        } else if (mode === "button") {
          toast.error(result.errorMessage || "Failed to sync stats")
        }
      } catch (error) {
        console.error("Manual sync error:", error)
        toast.error(mode === "hero" ? "Sync failed" : "Failed to sync stats")
      } finally {
        setIsUpdating(false)
      }
    },
    [applyStudent],
  )

  const handlePlatformAdded = useCallback(async () => {
    if (lockRef.current.isActive()) return

    setIsUpdating(true)
    try {
      // Wait briefly so the DB write from AddPlatformDialog completes
      await new Promise((resolve) => setTimeout(resolve, 1000))

      const result = await runSyncAndReload<StudentProfile>({
        fetchImpl: fetch,
        lock: lockRef.current,
        currentStudent: studentRef.current,
        allowEmpty: false,
      })

      if (result.skipped) return

      if (result.syncOk) {
        toast.success("Platform connected successfully!")
      } else {
        toast.success("Platform connected! Stats will be available shortly.")
      }

      if (result.userFetchOk) {
        if (result.updatedStudent) {
          applyStudent(result.updatedStudent)
        }
      } else {
        // Sync might have failed before user reload — still attempt one fresh user read
        const fresh = await fetchFreshUser<StudentProfile>(fetch)
        if (fresh.ok) {
          const next = selectUpdatedStudent(studentRef.current, fresh.user, { allowEmpty: false })
          if (next) applyStudent(next)
        } else {
          console.error("Failed to fetch updated user data")
          onFallbackRefresh?.()
        }
      }
    } catch (error) {
      console.error("Error in handlePlatformAdded:", error)
      toast.error("Platform connected but failed to update dashboard. Please refresh the page.")
      onFallbackRefresh?.()
    } finally {
      setIsUpdating(false)
    }
  }, [applyStudent, onFallbackRefresh])

  const handleUnlinkPlatform = useCallback(
    async (platformId: string, platformName: string) => {
      if (!lockRef.current.tryAcquire()) return

      setIsUpdating(true)
      try {
        const response = await fetch("/api/platforms/link", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: platformId }),
        })

        const data = await response.json()

        if (response.ok && data.success) {
          toast.success(`Successfully unlinked ${platformName}!`)

          // Always remove the unlinked platform from the screen immediately
          applyStudent(removePlatformLocally(studentRef.current, platformId))

          // Small delay to ensure database is updated, then reload fresh user (allowing empty map)
          await new Promise((resolve) => setTimeout(resolve, 500))

          try {
            const fresh = await fetchFreshUser<StudentProfile>(fetch)
            if (fresh.ok && fresh.user) {
              const next = selectUpdatedStudent(studentRef.current, fresh.user, { allowEmpty: true })
              if (next) applyStudent(next)
            }
          } catch (error) {
            console.error("Error fetching updated user data:", error)
            onFallbackRefresh?.()
          }
        } else {
          toast.error(data.error || "Failed to unlink platform")
        }
      } catch (error) {
        console.error("Unlink error:", error)
        toast.error("Failed to unlink platform. Please try again.")
      } finally {
        lockRef.current.release()
        setIsUpdating(false)
      }
    },
    [applyStudent, onFallbackRefresh],
  )

  return {
    isUpdating,
    isAutoSyncing,
    isSyncing: isUpdating || isAutoSyncing,
    syncPlatforms,
    handlePlatformAdded,
    handleUnlinkPlatform,
    syncStudentRef,
  }
}
