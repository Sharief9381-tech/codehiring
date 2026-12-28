import { getDatabase } from '@/backend/lib/database'
import { ObjectId } from 'mongodb'
import { getRoleSessionPolicy, isSessionIdleExpired } from '@/backend/lib/auth-security'
import type { UserRole } from '@/shared/types'

export interface SessionDocument {
  _id?: ObjectId
  token: string
  userId: string
  role: UserRole
  seq:   number      // matches users.sessionSeq — invalidated when a new login happens
  lastActivityAt?: Date
  expiresAt: Date
  createdAt: Date
}

export class SessionModel {
  private static collection = 'sessions'

  static async create(token: string, userId: string, role: UserRole, seq: number): Promise<SessionDocument> {
    const db = await getDatabase()
    const now = new Date()
    const { maxAgeMs } = getRoleSessionPolicy(role)
    const session = {
      _id: new ObjectId(),
      token,
      userId,
      role,
      seq,
      lastActivityAt: now,
      expiresAt: new Date(now.getTime() + maxAgeMs),
      createdAt: now,
    } as SessionDocument

    await db.collection(this.collection).insertOne(session)
    return session
  }

  static async findByToken(token: string): Promise<SessionDocument | null> {
    const db = await getDatabase()
    const session = await db.collection(this.collection).findOne({ token }) as SessionDocument | null
    if (!session) return null

    const now = Date.now()
    if (session.expiresAt < new Date(now) || isSessionIdleExpired(session.lastActivityAt, session.role, now)) {
      await this.delete(token)
      return null
    }

    // Slide idle timer forward when activity is older than 60s (avoids write on every request)
    const lastMs = session.lastActivityAt instanceof Date ? session.lastActivityAt.getTime() : 0
    if (now - lastMs > 60_000) {
      db.collection(this.collection)
        .updateOne({ token }, { $set: { lastActivityAt: new Date(now) } })
        .catch(() => {})
    }

    return session
  }

  static async delete(token: string): Promise<void> {
    const db = await getDatabase()
    await db.collection(this.collection).deleteOne({ token })
  }

  static async deleteExpired(): Promise<void> {
    const db = await getDatabase()
    await db.collection(this.collection).deleteMany({ 
      expiresAt: { $lt: new Date() } 
    })
  }

  static async deleteByUserId(userId: string): Promise<void> {
    const db = await getDatabase()
    await db.collection(this.collection).deleteMany({ userId })
  }
}