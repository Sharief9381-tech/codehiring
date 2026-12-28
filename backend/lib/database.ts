import { MongoClient, Db } from 'mongodb'
import { isEncryptedMongoUri, sanitizeDatabaseErrorMessage } from '@/backend/lib/db-security'
import { safeLogError } from '@/backend/lib/token-security'

const uri = process.env.MONGODB_URI

if (!uri) {
  console.warn('MONGODB_URI environment variable is not set. Database features will be disabled.')
} else if (process.env.NODE_ENV === 'production' && !isEncryptedMongoUri(uri, 'production')) {
  safeLogError('database:insecure-uri', new Error('UnencryptedMongoUriRejected'))
}

let client: MongoClient | null = null
let clientPromise: Promise<MongoClient> | null = null

function assertSafeUri(): string {
  if (!uri) {
    throw new Error(sanitizeDatabaseErrorMessage('database'))
  }
  if (process.env.NODE_ENV === 'production' && !isEncryptedMongoUri(uri, 'production')) {
    throw new Error(sanitizeDatabaseErrorMessage('tls-required'))
  }
  return uri
}

function getClientPromise(): Promise<MongoClient> | null {
  if (!uri) return null
  const safeUri = assertSafeUri()

  if (process.env.NODE_ENV === 'development') {
    const globalWithMongo = global as typeof globalThis & {
      _mongoClientPromise?: Promise<MongoClient>
      _mongoClient?: MongoClient
    }
    if (!globalWithMongo._mongoClientPromise) {
      const c = new MongoClient(safeUri, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 30000,
        maxPoolSize: 10,
      })
      globalWithMongo._mongoClient = c
      globalWithMongo._mongoClientPromise = c.connect().catch(err => {
        delete (global as any)._mongoClientPromise
        delete (global as any)._mongoClient
        throw err
      })
    }
    return globalWithMongo._mongoClientPromise
  }

  // Production — lazy singleton with TLS required
  if (!clientPromise) {
    client = new MongoClient(safeUri, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 30000,
      maxPoolSize: 10,
      maxIdleTimeMS: 270000,
      heartbeatFrequencyMS: 10000,
      tls: true,
      tlsAllowInvalidCertificates: false,
      tlsAllowInvalidHostnames: false,
    })
    clientPromise = client.connect().catch(err => {
      clientPromise = null
      client = null
      throw err
    })
  }
  return clientPromise
}

export async function getMongoClient(): Promise<MongoClient> {
  assertSafeUri()
  const promise = getClientPromise()
  if (!promise) {
    throw new Error(sanitizeDatabaseErrorMessage('database'))
  }
  return promise
}

export async function getDatabase(): Promise<Db> {
  assertSafeUri()
  const promise = getClientPromise()
  if (!promise) {
    throw new Error(sanitizeDatabaseErrorMessage('database'))
  }

  try {
    const connectedClient = await promise
    return connectedClient.db()
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      delete (global as any)._mongoClientPromise
      delete (global as any)._mongoClient
    } else {
      clientPromise = null
      client = null
    }
    safeLogError('database:connect', error)
    // Never leak connection strings, Atlas shard hostnames, or raw driver errors
    throw new Error(sanitizeDatabaseErrorMessage('database'))
  }
}

export function isDatabaseAvailable(): boolean {
  if (!uri) return false
  if (process.env.NODE_ENV === 'production') {
    return isEncryptedMongoUri(uri, 'production')
  }
  return true
}

export default null
