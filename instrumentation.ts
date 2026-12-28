/**
 * Next.js server bootstrap hook.
 * Validates mandatory production environment variables on startup
 * (skipped automatically during `next build` static analysis).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateStartupSecrets } = await import("./backend/lib/env")
    validateStartupSecrets()
  }
}
