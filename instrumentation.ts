/**
 * Next.js server startup hook — fails fast in production if required secrets are missing.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateStartupSecrets } = await import("@/backend/lib/env")
    validateStartupSecrets()
  }
}
