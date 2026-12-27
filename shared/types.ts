// lib/types.ts

import { ObjectId } from 'mongodb'

export type UserRole =
  | "student"
  | "college"
  | "college_admin"
  | "placement_officer"
  | "recruiter"
  | "company_admin"
  | "admin"
  | "super_admin"

export type VerificationStatus =
  | "pending_verification"
  | "under_review"
  | "additional_info_required"
  | "verified"
  | "rejected"
  | "suspended"

export interface BaseProfile {
  _id?: string | ObjectId
  email: string
  name: string
  role: UserRole
  accountStatus?: "active" | "suspended"
  verificationStatus?: VerificationStatus
  collegeId?: string
  companyId?: string
  createdAt: Date
  updatedAt: Date
  password?: string
}

export interface PlatformConnection {
  username: string
  linkedAt: Date
  lastSync?: Date
  isActive: boolean
  stats?: any
}

export interface CustomPlatform {
  id: string
  name: string
  url: string
  description?: string
  category?: string
  addedAt: Date
}

export interface StudentStats {
  totalProblems: number
  easyProblems: number
  mediumProblems: number
  hardProblems: number
  githubContributions: number
  contestsParticipated: number
  rating: number
}

export interface StudentProfile extends BaseProfile {
  role: "student"
  collegeCode: string
  rollNumber: string
  graduationYear: number
  branch: string
  degree?: string
  bio?: string
  phone?: string
  location?: string
  collegeName?: string
  skills: string[]
  linkedPlatforms?: {
    leetcode?: PlatformConnection
    codeforces?: PlatformConnection
    github?: PlatformConnection
    codechef?: PlatformConnection
    hackerrank?: PlatformConnection
    hackerearth?: PlatformConnection
    [key: string]: PlatformConnection | undefined
  }
  stats?: StudentStats
  isOpenToWork: boolean
  linkedinUrl?: string
  githubUrl?: string
  portfolioUrl?: string
  twitterUrl?: string
  resumeUrl?: string
}

export interface CollegeProfile extends BaseProfile {
  role: "college"
  collegeName: string
  collegeCode: string
  location?: string
  website?: string
  placementOfficerName?: string
  placementOfficerEmail?: string
  totalStudents?: number
  departments?: string[]
}

export interface RecruiterProfile extends BaseProfile {
  role: "recruiter"
  companyName: string
  companyWebsite?: string
  companySize?: string
  industry?: string
  designation: string
  hiringFor: string[]
  preferredSkills: string[]
}

export interface AdminProfile extends BaseProfile {
  role: "admin"
  permissions?: string[]
  isSuperAdmin?: boolean
}
