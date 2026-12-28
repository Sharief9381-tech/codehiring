/**
 * PATCH /api/drives/[id]/verify - Step 2: CodeHiring admin verifies a hiring request
 * Advances status from pending_review -> active or cancelled
 */
import { NextResponse } from "next/server"
import { requireAdmin } from "@/backend/lib/auth-guards"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { DriveModel } from "@/backend/lib/models/drive"
import { isDatabaseAvailable } from "@/backend/lib/database"

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, userId, response } = await requireAdmin()
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const { approved, note } = await req.json()

    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (drive.status !== "pending_review") {
      return NextResponse.json({ error: "Drive is not pending review" }, { status: 400 })
    }

    if (approved) {
      await DriveModel.update(id, {
        verifiedBy: userId,
        verifiedAt: new Date(),
      })
      await DriveModel.advanceStatus(id, "active", note || "Verified and activated by CodeHiring")
    } else {
      await DriveModel.advanceStatus(id, "cancelled", note || "Rejected during verification")
    }

    void logAccessEvent({
      actorId: userId,
      actorRole: String((user as any).role ?? "admin"),
      action: approved ? "drive_verified" : "drive_verification_rejected",
      entityType: "drive",
      entityId: id,
      outcome: "allowed",
      reason: String(note ?? ""),
    })

    return NextResponse.json({
      success: true,
      status: approved ? "active" : "cancelled",
      message: approved ? "Drive verified and activated" : "Drive rejected",
    })
  } catch (err) {
    console.error("Verify error:", err)
    return NextResponse.json({ error: "Failed to verify" }, { status: 500 })
  }
}
