import { MongoClient } from 'mongodb'

const uri = process.env.MONGODB_URI?.trim()
if (!uri) {
  console.error('Error: MONGODB_URI environment variable is required.')
  process.exit(1)
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })

try {
  await client.connect()
  const db = client.db()
  const cols = await db.listCollections().toArray()

  console.log(`\nConnected to MongoDB - database: ${db.databaseName}`)
  console.log(`Collections (${cols.length}):\n`)

  for (const col of cols) {
    const count = await db.collection(col.name).countDocuments()
    console.log(`  ${col.name.padEnd(20)} ${count} documents`)
  }
} finally {
  await client.close()
}
console.log('\nDone.')
