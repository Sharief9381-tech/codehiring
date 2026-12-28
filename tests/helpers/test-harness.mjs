/**
 * Disposable in-memory test database and fake external services.
 * Strictly prevents any connection to production MongoDB, AI providers, or SMTP servers.
 */
import crypto from "node:crypto"

export function assertNoProductionEnv(env = process.env) {
  const uri = String(env.MONGODB_URI || "").trim()
  if (!uri) return
  if (uri.startsWith("mongodb+srv://") || !/^(mongodb:\/\/)?(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(uri)) {
    throw new Error("Refusing to run tests against a non-local or production MONGODB_URI.")
  }
}

function getByPath(obj, path) {
  return path.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), obj)
}

function matchesFilter(doc, filter = {}) {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or") {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false
      continue
    }
    if (key.includes(".")) {
      const [head, tail] = key.split(".", 2)
      const val = doc[head]
      if (Array.isArray(val)) {
        if (cond && typeof cond === "object" && "$ne" in cond) {
          if (val.some((item) => item?.[tail] === cond.$ne)) return false
          continue
        }
        if (!val.some((item) => item?.[tail] === cond)) return false
        continue
      }
      const nested = getByPath(doc, key)
      if (nested !== cond) return false
      continue
    }
    const actual = doc[key]
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("$ne" in cond && actual === cond.$ne) return false
      if ("$gt" in cond) {
        const a = actual instanceof Date ? actual.getTime() : Number(actual)
        const b = cond.$gt instanceof Date ? cond.$gt.getTime() : Number(cond.$gt)
        if (!Number.isFinite(a) || !(a > b)) return false
      }
      if ("$exists" in cond && (actual !== undefined) !== cond.$exists) return false
      continue
    }
    if (actual instanceof Date && cond instanceof Date) {
      if (actual.getTime() !== cond.getTime()) return false
      continue
    }
    if (actual !== cond) return false
  }
  return true
}

function applyUpdate(doc, update = {}) {
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      if (k.includes(".$.")) {
        const [arrKey, fieldKey] = k.split(".$.")
        if (Array.isArray(doc[arrKey]) && doc[arrKey].length > 0) {
          doc[arrKey][0][fieldKey] = v
        }
      } else {
        doc[k] = v
      }
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset)) {
      delete doc[k]
    }
  }
  if (update.$inc) {
    for (const [k, delta] of Object.entries(update.$inc)) {
      doc[k] = Number(doc[k] ?? 0) + Number(delta)
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      if (!Array.isArray(doc[k])) doc[k] = []
      doc[k].push(structuredClone(v))
    }
  }
}

export function createMemoryCollection() {
  const docs = []
  return {
    async insertOne(doc) {
      const copy = structuredClone(doc)
      if (!copy._id) copy._id = crypto.randomBytes(12).toString("hex")
      docs.push(copy)
      return { insertedId: copy._id }
    },
    async findOne(filter) {
      const found = docs.find((d) => matchesFilter(d, filter))
      return found ? structuredClone(found) : null
    },
    async updateOne(filter, update, opts = {}) {
      const found = docs.find((d) => matchesFilter(d, filter))
      if (!found) {
        if (opts.upsert) {
          const fresh = { _id: crypto.randomBytes(12).toString("hex"), ...(update.$setOnInsert ?? {}) }
          applyUpdate(fresh, update)
          docs.push(fresh)
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 }
        }
        return { matchedCount: 0, modifiedCount: 0 }
      }
      applyUpdate(found, update)
      return { matchedCount: 1, modifiedCount: 1 }
    },
    async findOneAndUpdate(filter, update) {
      const found = docs.find((d) => matchesFilter(d, filter))
      if (!found) return null
      applyUpdate(found, update)
      return structuredClone(found)
    },
    async findOneAndDelete(filter) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter))
      if (idx === -1) return null
      const [removed] = docs.splice(idx, 1)
      return structuredClone(removed)
    },
    async deleteOne(filter) {
      const idx = docs.findIndex((d) => matchesFilter(d, filter))
      if (idx === -1) return { deletedCount: 0 }
      docs.splice(idx, 1)
      return { deletedCount: 1 }
    },
    async deleteMany(filter) {
      let deletedCount = 0
      for (let i = docs.length - 1; i >= 0; i--) {
        if (matchesFilter(docs[i], filter)) {
          docs.splice(i, 1)
          deletedCount++
        }
      }
      return { deletedCount }
    },
    async countDocuments(filter = {}) {
      return docs.filter((d) => matchesFilter(d, filter)).length
    },
  }
}

export function createMemoryDb() {
  const cols = new Map()
  return {
    collection(name) {
      if (!cols.has(name)) cols.set(name, createMemoryCollection())
      return cols.get(name)
    },
    reset() {
      cols.clear()
    },
  }
}

export function createFakeEmailService({ shouldFail = false } = {}) {
  const sent = []
  return {
    sent,
    async sendEmail(msg) {
      if (shouldFail) return { success: false, error: "Fake SMTP failure" }
      sent.push({ ...msg, sentAt: new Date() })
      return { success: true }
    },
  }
}

export function createFakeAIService(handler) {
  let calls = 0
  return {
    getCalls: () => calls,
    async chat(prompt) {
      calls++
      if (handler) return handler(calls, prompt)
      return JSON.stringify({ score: 85, feedback: "Fake AI evaluation OK" })
    },
  }
}

export function createFakeExecutorService({ responses = {} } = {}) {
  const calls = []
  return {
    calls,
    async execute({ language, code, stdin, timeoutMs }) {
      calls.push({ language, code, stdin, timeoutMs })
      if (responses[language]) return responses[language]({ code, stdin, timeoutMs })
      return { output: stdin ? String(Number(stdin) * 2) : "ok", error: "", runtimeMs: 12, tle: false, outputTruncated: false }
    },
  }
}
