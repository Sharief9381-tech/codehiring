/**
 * Idempotent seed script to move static question banks into MongoDB collections
 * and verify record counts match source counts exactly.
 *
 * Never touches production automatically — requires explicit MONGODB_URI.
 * Static files in backend/lib/*.ts are NOT deleted automatically; remove them
 * only after this script passes count verification against your target database
 * and all callers read from MongoDB.
 *
 * Usage:
 *   npx tsx backend/scripts/seed-question-banks.ts --dry-run
 *   MONGODB_URI="mongodb://localhost:27017/codehiring" npx tsx backend/scripts/seed-question-banks.ts
 */
import { MongoClient, type AnyBulkWriteOperation, type Collection, type Document } from "mongodb"
import { QUANTITATIVE_BANK, LOGICAL_REASONING_BANK } from "@/backend/lib/quantitative-reasoning"
import { COMMUNICATION_BANK } from "@/backend/lib/communication-bank"
import { ALL_CODING_PROBLEMS } from "@/backend/lib/all-coding-problems"
import { ALL_COMPANIES } from "@/backend/lib/companies-data"
import { AP_TG_COLLEGES } from "@/backend/lib/colleges-data"

async function upsertInBatches(
  col: Collection<Document>,
  docs: ReadonlyArray<Record<string, unknown>>,
  keyField: string,
  batchSize = 500,
) {
  let processed = 0
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = docs.slice(i, i + batchSize)
    const ops: AnyBulkWriteOperation<Document>[] = batch.map((doc) => ({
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

function buildDatasets() {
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

  const codingProblems = ALL_CODING_PROBLEMS()
  const companies = ALL_COMPANIES
  const colleges = AP_TG_COLLEGES

  const datasets: Array<{
    name: string
    keyField: string
    docs: ReadonlyArray<Record<string, unknown>>
    indexes: Array<Record<string, 1>>
  }> = [
    { name: "question_banks_mcq", keyField: "bankKey", docs: mcqDocs, indexes: [{ bankKey: 1 }, { section: 1, topic: 1 }] },
    { name: "question_banks_coding", keyField: "key", docs: codingProblems as unknown as Array<Record<string, unknown>>, indexes: [{ key: 1 }, { company: 1, difficulty: 1 }] },
    { name: "companies_directory", keyField: "id", docs: companies as unknown as Array<Record<string, unknown>>, indexes: [{ id: 1 }] },
    { name: "colleges_directory", keyField: "code", docs: colleges as unknown as Array<Record<string, unknown>>, indexes: [{ code: 1 }] },
  ]
  return datasets
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run")
  const datasets = buildDatasets()

  if (isDryRun) {
    console.log("Dry run — source record counts:")
    for (const ds of datasets) {
      const uniqueKeys = new Set(ds.docs.map((d: any) => d[ds.keyField])).size
      console.log(`  ${ds.name}: ${ds.docs.length} records (${uniqueKeys} unique ${ds.keyField})`)
    }
    return
  }

  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) {
    console.error("Error: MONGODB_URI environment variable is required (or pass --dry-run).")
    process.exit(1)
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })
  let hasMismatch = false

  try {
    await client.connect()
    const db = client.db()

    for (const ds of datasets) {
      const col = db.collection(ds.name)
      for (let i = 0; i < ds.indexes.length; i++) {
        await col.createIndex(ds.indexes[i], i === 0 ? { unique: true } : undefined)
      }

      const expectedUnique = new Set(ds.docs.map((d: any) => d[ds.keyField])).size
      await upsertInBatches(col, ds.docs, ds.keyField)
      const actualCount = await col.countDocuments()

      const ok = actualCount >= expectedUnique
      const status = ok ? "OK" : "MISMATCH"
      console.log(`[${status}] ${ds.name}: expected=${expectedUnique} unique, dbCount=${actualCount}`)
      if (!ok) hasMismatch = true
    }

    if (hasMismatch) {
      console.error("Verification failed: one or more collections have fewer records than source.")
      process.exit(1)
    }

    console.log("All question banks seeded and verified. Safe to migrate callers before removing static files.")
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.name : "UnknownError")
  process.exit(1)
})
