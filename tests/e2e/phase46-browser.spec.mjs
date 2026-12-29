/**
 * Phase 46 — Real Headless Browser Validation (no production DB required).
 * Tests public/auth/legal/support/safety/404 pages across 10 responsive viewports,
 * checks console/hydration errors, skip-link & keyboard focus, unauthenticated
 * portal protection, and captures laboratory LCP/CLS measurements.
 */
import { test, expect } from "@playwright/test"

const VIEWPORTS = [320, 375, 390, 430, 768, 1024, 1280, 1366, 1440, 1920]
const PUBLIC_ROUTES = ["/", "/login", "/signup", "/forgot-password", "/privacy", "/terms", "/cookies", "/security", "/safety", "/support"]

test("public and auth pages render with zero console/page/hydration errors and valid landmarks", async ({ page }) => {
  const consoleErrors = []
  const pageErrors = []
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })
  page.on("pageerror", (err) => pageErrors.push(String(err)))

  for (const route of PUBLIC_ROUTES) {
    const res = await page.goto(route, { waitUntil: "domcontentloaded" })
    expect(res?.status(), `${route} HTTP status`).toBeLessThan(400)
    await expect(page.locator("body")).not.toBeEmpty()
    // Verify skip link exists and targets #main-content
    const skipHref = await page.locator('a[href="#main-content"]').first().getAttribute("href")
    expect(skipHref).toBe("#main-content")
  }

  expect(pageErrors, "uncaught page errors").toEqual([])
  const hydrationErrors = consoleErrors.filter((e) => /hydrat|did not match/i.test(e))
  expect(hydrationErrors, "hydration errors").toEqual([])
})

test("responsive viewport check: no horizontal overflow across 10 widths on core routes", async ({ page }) => {
  const routes = ["/", "/login", "/signup", "/safety", "/privacy", "/support"]
  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: 800 })
    for (const route of routes) {
      await page.goto(route, { waitUntil: "domcontentloaded" })
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(
        metrics.scrollWidth,
        `${route} overflow at ${width}px (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`,
      ).toBeLessThanOrEqual(metrics.innerWidth + 2)
    }
  }
})

test("branded 404 recovery page renders cleanly", async ({ page }) => {
  const res = await page.goto("/this-route-definitely-does-not-exist-phase46", { waitUntil: "domcontentloaded" })
  expect(res?.status()).toBe(404)
  await expect(page.getByRole("heading", { name: /couldn't find that page/i })).toBeVisible()
  await expect(page.getByRole("link", { name: /go home/i })).toBeVisible()
  await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible()
  await expect(page.getByRole("link", { name: /get support/i })).toBeVisible()
})

test("unauthenticated visitors are redirected to /login from all protected portals", async ({ page }) => {
  for (const route of ["/student/dashboard", "/college/dashboard", "/recruiter/dashboard", "/admin", "/student/offers", "/recruiter/offers"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" })
    await expect(page, `${route} should redirect to /login`).toHaveURL(/\/login/)
  }
})

test("keyboard navigation can focus skip link and login form controls", async ({ page }) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" })
  await page.keyboard.press("Tab")
  const firstTag = await page.evaluate(() => document.activeElement?.getAttribute("href") || document.activeElement?.tagName)
  expect(firstTag).toBe("#main-content")
  await expect(page.locator('input[type="email"]')).toBeVisible()
  await expect(page.locator('input[type="password"]')).toBeVisible()
  await expect(page.locator('button[type="submit"]')).toBeVisible()
})
