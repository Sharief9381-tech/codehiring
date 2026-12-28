/**
 * End-to-end browser journeys for Student, College, Recruiter, and Admin portals.
 * Requires @playwright/test and a disposable local test database seeded with test users.
 * Never run destructive tests against production.
 *
 * Run with:
 *   npx playwright install chromium
 *   npm run test:e2e
 */
import { test, expect } from "@playwright/test"

const studentEmail = process.env.E2E_STUDENT_EMAIL || "student.test@example.com"
const studentPassword = process.env.E2E_STUDENT_PASSWORD || "TestPass!1234567"
const recruiterEmail = process.env.E2E_RECRUITER_EMAIL || "recruiter.test@example.com"
const recruiterPassword = process.env.E2E_RECRUITER_PASSWORD || "TestPass!1234567"
const collegeEmail = process.env.E2E_COLLEGE_EMAIL || "college.test@example.com"
const collegePassword = process.env.E2E_COLLEGE_PASSWORD || "TestPass!1234567"
const adminEmail = process.env.E2E_ADMIN_EMAIL || "admin.test@example.com"
const adminPassword = process.env.E2E_ADMIN_PASSWORD || "TestPass!1234567"

async function login(page, email, password) {
  await page.goto("/login")
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.click('button[type="submit"]')
}

test("unauthenticated users are redirected to /login from all four protected portals", async ({ page }) => {
  for (const route of ["/student/dashboard", "/recruiter/dashboard", "/college/dashboard", "/admin"]) {
    await page.goto(route)
    await expect(page).toHaveURL(/\/login/)
  }
})

test("student journey: login, profile, analytics, drives, compare, privacy, cross-portal block, logout", async ({ page }) => {
  await login(page, studentEmail, studentPassword)
  await expect(page).toHaveURL(/\/student\/dashboard/)
  for (const route of [
    "/student/profile",
    "/student/platforms",
    "/student/analytics",
    "/student/compare",
    "/student/drives",
    "/student/jobs",
    "/student/applications",
    "/student/resume",
  ]) {
    await page.goto(route)
    await expect(page).toHaveURL(new RegExp(route.replace(/\//g, "\\/")))
  }
  // Cross-portal isolation: student blocked from recruiter, college, admin
  for (const forbidden of ["/recruiter/dashboard", "/college/dashboard", "/admin"]) {
    await page.goto(forbidden)
    await expect(page).not.toHaveURL(new RegExp(`^.*${forbidden.replace(/\//g, "\\/")}$`))
  }
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})

test("college journey: login, students, companies, drives, announcements, analytics, reports, logout", async ({ page }) => {
  await login(page, collegeEmail, collegePassword)
  await expect(page).toHaveURL(/\/college\/dashboard/)
  for (const route of [
    "/college/profile",
    "/college/students",
    "/college/companies",
    "/college/drives",
    "/college/announcements",
    "/college/analytics",
    "/college/reports",
  ]) {
    await page.goto(route)
    await expect(page).toHaveURL(new RegExp(route.replace(/\//g, "\\/")))
  }
  await page.goto("/admin")
  await expect(page).not.toHaveURL(/\/admin$/)
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})

test("recruiter journey: login, search, shortlists, jobs, pipeline, interviews, analytics, reports, logout", async ({ page }) => {
  await login(page, recruiterEmail, recruiterPassword)
  await expect(page).toHaveURL(/\/recruiter\/dashboard/)
  for (const route of [
    "/recruiter/profile",
    "/recruiter/search",
    "/recruiter/shortlists",
    "/recruiter/jobs",
    "/recruiter/pipeline",
    "/recruiter/interviews",
    "/recruiter/drives",
    "/recruiter/analytics",
    "/recruiter/reports",
    "/recruiter/settings",
  ]) {
    await page.goto(route)
    await expect(page).toHaveURL(new RegExp(route.replace(/\//g, "\\/")))
  }
  await page.goto("/admin")
  await expect(page).not.toHaveURL(/\/admin$/)
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})

test("admin journey: authorized login, console renders, logout", async ({ page }) => {
  await login(page, adminEmail, adminPassword)
  await expect(page).toHaveURL(/\/admin/)
  await expect(page.locator("body")).not.toContainText("404")
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})
