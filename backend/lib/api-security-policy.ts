/**
 * Server-side Active API Security Policy Engine & Shared Resource Budget Wrapper.
 * Actively consumes `backend/lib/api-security-registry.json` at runtime.
 */
import { NextResponse } from "next/server"
import registryData from "./api-security-registry.json"
import { rateLimitDistributed } from "./rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds, type RateLimitCategory } from "./rate-limit-policy"
import {
  acquireConcurrencyLeases,
  releaseConcurrencyLeases,
  consumeDailyQuota,
  getDailyQuotaLimit,
} from "./distributed-lease"
import { logAccessEvent } from "./access-audit"

export interface EndpointSecurityPolicy {
  path: string
  file: string
  method: string
  classification: string
  authRequired: boolean
  allowedRoles: string[]
  orgVerificationRequired: boolean
  rateLimitCategory: RateLimitCategory
  csrfRequired: boolean
  idempotencyRecommended: boolean
  maxBodyBytes: number
  auditLogged: boolean
}

const POLICY_INDEX = new Map<string, EndpointSecurityPolicy>()
for (const e of (registryData as { endpoints: EndpointSecurityPolicy[] }).endpoints) {
  POLICY_INDEX.set(`${e.method.toUpperCase()} ${e.path}`, e)
}

export function getEndpointPolicy(path: string, method: string): EndpointSecurityPolicy | null {
  return POLICY_INDEX.get(`${method.toUpperCase()} ${path}`) ?? null
}

export function getRegistrySummary() {
  return {
    version: (registryData as any).version,
    totalEndpoints: (registryData as any).totalEndpoints,
  }
}

export interface ResourceBudgetResult {
  allowed: boolean
  leaseIds: string[]
  release: () => Promise<void>
  response: NextResponse | null
}

/**
 * Reusable fail-closed protection wrapper for expensive AI, sync, report, and execution routes.
 * Applies:
 *   1. Distributed rate limit (policy matrix + env override)
 *   2. Daily user (+ optional org) resource quota
 *   3. Atomic distributed concurrency leases (user + optional org + global)
 *   4. Privacy-safe audit logging on denials
 */
export async function enforceResourceBudget(params: {
  action: string
  category: RateLimitCategory
  userId: string
  userRole: string
  orgId?: string | null
  dailyUserLimit?: number
  dailyOrgLimit?: number
  maxUserConcurrent?: number
  maxGlobalConcurrent?: number
  leaseTtlMs?: number
}): Promise<ResourceBudgetResult> {
  const noop = async () => {}
  const rlPolicy = getRateLimitPolicy(params.category)

  const rl = await rateLimitDistributed(params.userId, params.action, rlPolicy.limit, rlPolicy.windowMs, {
    failClosed: rlPolicy.failClosed,
  })
  if (!rl.allowed) {
    void logAccessEvent({
      actorId: params.userId,
      actorRole: params.userRole,
      organizationId: params.orgId ?? null,
      action: rl.unavailable ? `rl_unavailable:${params.action}` : `rl_exceeded:${params.action}`,
      entityType: "route",
      entityId: params.action,
      outcome: "denied",
      reason: rl.unavailable ? "rate_limit_store_unavailable" : "rate_limit_exceeded",
    })
    return {
      allowed: false,
      leaseIds: [],
      release: noop,
      response: NextResponse.json(
        {
          error: rl.unavailable
            ? "Service temporarily unavailable. Please retry shortly."
            : "Too many requests. Please wait before trying again.",
        },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      ),
    }
  }

  if (params.dailyUserLimit && params.dailyUserLimit > 0) {
    const quotaKey = params.category
    const limit = getDailyQuotaLimit(quotaKey, params.dailyUserLimit)
    const dq = await consumeDailyQuota(params.userId, params.action, limit, { failClosed: true })
    if (!dq.allowed) {
      void logAccessEvent({
        actorId: params.userId,
        actorRole: params.userRole,
        organizationId: params.orgId ?? null,
        action: `daily_quota_exceeded:${params.action}`,
        entityType: "route",
        entityId: params.action,
        outcome: "denied",
        reason: dq.unavailable ? "quota_store_unavailable" : "daily_quota_reached",
      })
      return {
        allowed: false,
        leaseIds: [],
        release: noop,
        response: NextResponse.json(
          {
            error: dq.unavailable
              ? "Service temporarily unavailable. Please retry shortly."
              : "Daily usage quota reached. Please try again tomorrow.",
          },
          { status: dq.unavailable ? 503 : 429 },
        ),
      }
    }
  }

  if (params.orgId && params.dailyOrgLimit && params.dailyOrgLimit > 0) {
    const oq = await consumeDailyQuota(`org:${params.orgId}`, `${params.action}_org`, params.dailyOrgLimit, {
      failClosed: true,
    })
    if (!oq.allowed) {
      return {
        allowed: false,
        leaseIds: [],
        release: noop,
        response: NextResponse.json(
          { error: oq.unavailable ? "Service temporarily unavailable." : "Organization daily quota reached." },
          { status: oq.unavailable ? 503 : 429 },
        ),
      }
    }
  }

  const buckets: Array<{ name: string; maxConcurrent: number }> = []
  if (params.maxUserConcurrent && params.maxUserConcurrent > 0) {
    buckets.push({ name: `${params.action}:user:${params.userId}`, maxConcurrent: params.maxUserConcurrent })
  }
  if (params.maxGlobalConcurrent && params.maxGlobalConcurrent > 0) {
    buckets.push({ name: `${params.action}:global`, maxConcurrent: params.maxGlobalConcurrent })
  }

  if (buckets.length > 0) {
    const lease = await acquireConcurrencyLeases(buckets, params.leaseTtlMs ?? 45_000)
    if (!lease.acquired) {
      void logAccessEvent({
        actorId: params.userId,
        actorRole: params.userRole,
        organizationId: params.orgId ?? null,
        action: `concurrency_exceeded:${params.action}`,
        entityType: "route",
        entityId: lease.blockedBucket ?? params.action,
        outcome: "denied",
        reason: lease.unavailable ? "lease_store_unavailable" : "concurrency_limit_reached",
      })
      return {
        allowed: false,
        leaseIds: [],
        release: noop,
        response: NextResponse.json(
          {
            error: lease.unavailable
              ? "Service temporarily unavailable. Please retry shortly."
              : "Too many simultaneous requests. Please wait for the current one to finish.",
          },
          {
            status: lease.unavailable ? 503 : 429,
            headers: lease.unavailable ? undefined : { "Retry-After": "2" },
          },
        ),
      }
    }
    return {
      allowed: true,
      leaseIds: lease.leaseIds,
      release: () => releaseConcurrencyLeases(lease.leaseIds),
      response: null,
    }
  }

  return { allowed: true, leaseIds: [], release: noop, response: null }
}

/**
 * Shared provider execution wrapper with bounded exponential backoff + jitter
 * and circuit-breaker isolation (does NOT retry 4xx client errors).
 */
export async function callWithRetryAndBreaker<T>(
  breaker: { canRequest(): boolean; recordSuccess(): void; recordFailure(): void },
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  if (!breaker.canRequest()) {
    throw new Error("PROVIDER_CIRCUIT_OPEN")
  }
  const maxRetries = Math.min(3, Math.max(0, options.maxRetries ?? 1))
  const baseDelayMs = options.baseDelayMs ?? 250
  let lastErr: unknown

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn()
      breaker.recordSuccess()
      return result
    } catch (err: any) {
      lastErr = err
      const status = Number(err?.status ?? 0)
      if (status >= 400 && status < 500 && status !== 429) {
        throw err
      }
      breaker.recordFailure()
      if (attempt < maxRetries) {
        const jitter = Math.floor(Math.random() * 150)
        const waitMs = baseDelayMs * 2 ** attempt + jitter
        await new Promise((r) => setTimeout(r, waitMs))
      }
    }
  }
  throw lastErr
}
