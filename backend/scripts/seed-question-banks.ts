/**
 * Idempotent seed script to move static question banks into MongoDB collections.
 * Never touches production automatically — requires explicit MONGODB_URI.
 *
 * Collections created/upserted:
 *   - question_banks_mcq     (quantitative, logical, verbal/communication)
 *   - question_banks_coding  (unified coding problems)
 *   - companies_directory    (company metadata)
 *   - colleges_directory     (college metadata)
 *
 * Usage:
 *   MONGODB_URI="mongodb://localhost:27017/codehiring" npx tsx backend/scripts/seed-question-banks.ts
 */
import { MongoClient } from "mongodb"
import { QUANTITATIVE_BANK, LOGICAL_REASONING_BANK } from "@/backend/lib/quantitative-reasoning"
import { COMMUNICATION_BANK } from "@/backend/lib/communication-bank"
import { ALL_CODING_PROBLEMS } from "@/backend/lib/all-coding-problems"
import { ALL_COMPANIES } from "@/backend/lib/companies-data"
import { COLLEGES_DATA } from "@/backend/lib/colleges-data"

async function upsertInBatches(col: any, docs: any[], keyField: string, batchSize = 500) {
  let processed = 0
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = docs.slice(i, i + batchSize)
    const ops = batch.map((doc) => ({
      updateOne: {
        filter: { [keyField]: doc[keyField] },
        update: { $set: { ...doc, updatedAt: new Date() } },
        upsert: true,
      },
    }))
    if (ops.length > 0) {
      await col.bulkWrite(ops, { ordered: false })
      processed += ops.length
    }
  }
  return processed
}

async function main() {
  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) {
    console.error("Error: MONGODB_URI environment variable is required.")
    process.exit(1)
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })
  try {
    await client.connect()
    const db = client.db()

    const mcqCol = db.collection("question_banks_mcq")
    await mcqCol.createIndex({ bankKey: 1 }, { unique: true })
    await mcqCol.createIndex({ section: 1, topic: 1 })

    const mcqDocs = [
      ...QUANTITATIVE_BANK.map((q: any, i: number) => ({
        ...q,
        section: "quantitative",
        bankKey: `quantitative:${q.id ?? i}`,
      })),
      ...LOGICAL_REASONING_BANK.map((q: any, i: number) => ({
        ...q,
        section: "logical",
        bankKey: `logical:${q.id ?? i}`,
      })),
      ...COMMUNICATION_BANK.map((q: any, i: number) => ({
        ...q,
        section: "verbal",
        bankKey: `verbal:${q.id ?? i}`,
      })),
    ]
    const mcqCount = await upsertInBatches(mcqCol, mcqDocs, "bankKey")
    console.log(`Upserted ${mcqCount} MCQ questions into question_banks_mcq.`)

    const codingCol = db.collection("question_banks_coding")
    await codingCol.createIndex({ key: 1 }, { unique: true })
    await codingCol.createIndex({ company: 1, difficulty: 1 })
    const codingProblems = ALL_CODING_PROBLEMS()
    const codingCount = await upsertInBatches(codingCol, codingProblems, "key")
    console.log(`Upserted ${codingCount} coding problems into question_banks_coding.`)

    const companiesCol = db.collection("companies_directory")
    await companiesCol.createIndex({ id: 1 }, { unique: true })
    const companiesCount = await upsertInBatches(companiesCol, ALL_COMPANIES, "id")
    console.log(`Upserted ${companiesCount} companies into companies_directory.`)

    const collegesCol = db.collection("colleges_directory")
    await collegesCol.createIndex({ code: 1 }, { unique: true })
    const collegesCount = await upsertInBatches(collegesCol, COLLEGES_DATA as any[], "code")
    console.log(`Upserted ${collegesCount} colleges into colleges_directory.`)
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
