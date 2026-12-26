#!/usr/bin/env node

const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

console.log('Setting up CodeHiring...\n')

const envPath = path.join(process.cwd(), '.env.local')
if (!fs.existsSync(envPath)) {
  console.log('Creating .env.local file...')
  const nextAuthSecret = crypto.randomBytes(32).toString('hex')
  const cronSecret = crypto.randomBytes(32).toString('hex')
  const executorSecret = crypto.randomBytes(32).toString('hex')

  const envContent = `# MongoDB Database URL
# Local: mongodb://localhost:27017/codehiring
MONGODB_URI=mongodb://localhost:27017/codehiring

# Generated secrets (replace per environment)
NEXTAUTH_SECRET=${nextAuthSecret}
NEXTAUTH_URL=http://localhost:3000
CRON_SECRET=${cronSecret}

# Code executor
EXECUTOR_URL=http://localhost:4000
EXECUTOR_SECRET=${executorSecret}

# Environment
NODE_ENV=development
`

  fs.writeFileSync(envPath, envContent, { mode: 0o600 })
  console.log('Created .env.local with randomly generated secrets.')
} else {
  console.log('.env.local already exists.')
}

const uri = process.env.MONGODB_URI?.trim()
if (!uri) {
  console.log('MONGODB_URI is not set in current environment; skipping connectivity check.')
  process.exit(0)
}

try {
  const { MongoClient } = require('mongodb')
  console.log('Testing MongoDB connection...')
  MongoClient.connect(uri, { serverSelectionTimeoutMS: 5000 })
    .then(client => {
      console.log('MongoDB connection successful!')
      return client.close()
    })
    .catch(error => {
      console.log('MongoDB connection failed:', error.message)
    })
} catch {
  console.log('MongoDB package not installed. Run: npm install')
}
