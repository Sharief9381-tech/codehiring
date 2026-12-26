#!/usr/bin/env node
/**
 * Create or promote an admin user safely using environment variables.
 * Never hardcodes credentials and never logs passwords.
 *
 * Usage:
 *   MONGODB_URI=... ADMIN_EMAIL=... ADMIN_PASSWORD=... node backend/scripts/create-admin.mjs
 *
 * Optional:
 *   ADMIN_NAME="System Administrator"
 */
import bcrypt from "bcryptjs"
import { MongoClient } from "mongodb"

const uri = process.env.MONGODB_URI?.trim()
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
const password = process.env.ADMIN_PASSWORD
const name = process.env.ADMIN_NAME?.trim() || "System Administrator"

if (!uri) {
  console.error("Error: MONGODB_URI environment variable is required.")
  process.exit(1)
}
if (!email || !email.includes("@")) {
  console.error("Error: Valid ADMIN_EMAIL environment variable is required.")
  process.exit(1)
}
if (!password || password.length < 12) {
  console.error("Error: ADMIN_PASSWORD environment variable is required and must be at least 12 characters.")
  process.exit(1)
}

const hashedPassword = await bcrypt.hash(password, 12)
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })

try {
  await client.connect()
  const db = client.db()
  const users = db.collection("users")
  const now = new Date()

  const existing = await users.findOne({ email })
  if (existing) {
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          role: "admin",
          password: hashedPassword,
          name: existing.name || name,
          updatedAt: now,
        },
        $unset: {
          resetToken: "",
          resetTokenExpires: "",
        },
      }
    )
    console.log(`Updated existing user (${email}) to admin role.`)
  } else {
    await users.insertOne({
      email,
      name,
      password: hashedPassword,
      role: "admin",
      emailVerified: true,
      sessionSeq: 0,
      createdAt: now,
      updatedAt: now,
    })
    console.log(`Created admin user (${email}).`)
  }
} finally {
  await client.close()
}
