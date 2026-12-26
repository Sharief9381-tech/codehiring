/**
 * POST /api/admin/seed-rag
 * Seeds all PYQs from question-bank.ts into MongoDB with OpenAI embeddings.
 * Run once after setting up the Atlas Vector Search index.
 *
 * Protected by SEED_SECRET or NEXTAUTH_SECRET.
 *
 * Atlas Vector Search Index (create in Atlas UI → Search → Create Search Index → JSON):
 * Collection: pyq_embeddings
 * Index name: pyq_vector_index
 * {
 *   "fields": [{
 *     "type": "vector",
 *     "path": "embedding",
 *     "numDimensions": 1536,
 *     "similarity": "cosine"
 *   }]
 * }
 */

import { NextResponse } from "next/server"
import { requireAdmin } from "@/backend/lib/auth-guards"
import {
  TCS_QUANT, TCS_LOGICAL, TCS_VERBAL,
  INFOSYS_QUANT, INFOSYS_PSEUDO,
  WIPRO_QUANT, COGNIZANT_QUANT,
  AMAZON_CODING, GOOGLE_CODING,
  type PYQ,
} from "@/backend/lib/question-bank"
import { upsertPYQsBulk, countPYQs } from "@/backend/lib/rag/vector-store"

// All PYQs across all companies
const ALL_PYQS: PYQ[] = [
  ...TCS_QUANT,
  ...TCS_LOGICAL,
  ...TCS_VERBAL,
  ...INFOSYS_QUANT,
  ...INFOSYS_PSEUDO,
  ...WIPRO_QUANT,
  ...COGNIZANT_QUANT,
  ...AMAZON_CODING,
  ...GOOGLE_CODING,
]

export async function POST(req: Request) {
  const { response } = await requireAdmin()
  if (response) return response
  try {
    const body = await req.json().catch(() => ({}))

    // OpenAI check removed — embed.ts now falls back to local hash embedding
    // so seeding works even without OpenAI credits

    const before = await countPYQs()

    // Process in batches of 20 (OpenAI batch embedding limit)
    const BATCH_SIZE = 20
    let seeded = 0

    for (let i = 0; i < ALL_PYQS.length; i += BATCH_SIZE) {
      const batch = ALL_PYQS.slice(i, i + BATCH_SIZE)
      await upsertPYQsBulk(batch)
      seeded += batch.length
    }

    const after = await countPYQs()

    return NextResponse.json({
      success: true,
      seeded,
      totalInDB: after,
      newInserted: after - before,
      message: `Seeded ${seeded} PYQs. Total in DB: ${after}`,
    })
  } catch (err: any) {
    console.error("RAG seed error:", err)
    return NextResponse.json(
      { error: err.message ?? "Seed failed" },
      { status: 500 }
    )
  }
}

export async function GET() {
  const { response } = await requireAdmin()
  if (response) return response

  const total = await countPYQs()
  return NextResponse.json({ total, message: `${total} PYQs in vector store` })
}
