/**
 * End-to-end browser journeys for Student, Recruiter, and College roles.
 * Requires @playwright/test and a disposable local test database seeded with test users.
 *
 * Run with:
 *   npm install -D @playwright/test
 *   npx playwright install chromium
 *   npm run test:e2e
 */
import { test, expect } from "@playwright/test"

const studentEmail = process.env.E2E_STUDENT_EMAIL || "student.test@example.com"
const studentPassword = process.env.E2E_STUDENT_PASSWORD || "TestPass!1234"
const recruiterEmail = process.env.E2E_RECRUITER_EMAIL || "recruiter.test@example.com"
const recruiterPassword = process.env.E2E_RECRUITER_PASSWORD || "TestPass!1234"
const collegeEmail = process.env.E2E_COLLEGE_EMAIL || "college.test@example.com"
const collegePassword = process.env.E2E_COLLEGE_PASSWORD || "TestPass!1234"

async function login(page, email, password) {
  await page.goto("/login")
  await page.fill('input[type="email"]', email)
  await page.fill('input[type="password"]', password)
  await page.click('button[type="submit"]')
}

test("unauthenticated users are redirected to /login from protected dashboards", async ({ page }) => {
  for (const route of ["/student/dashboard", "/recruiter/dashboard", "/college/dashboard"]) {
    await page.goto(route)
    await expect(page).toHaveURL(/\/login/)
  }
})

test("student journey: login, browse jobs & drives, blocked from recruiter, logout", async ({ page }) => {
  await login(page, studentEmail, studentPassword)
  await expect(page).toHaveURL(/\/student\/dashboard/)
  await page.goto("/student/drives")
  await expect(page).toHaveURL(/\/student\/drives/)
  // Wrong role redirect
  await page.goto("/recruiter/dashboard")
  await expect(page).toHaveURL(/\/student\/dashboard/)
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})

test("recruiter journey: login, view jobs & drives, shortlists, logout", async ({ page }) => {
  await login(page, recruiterEmail, recruiterPassword)
  await expect(page).toHaveURL(/\/recruiter\/dashboard/)
  await page.goto("/recruiter/jobs")
  await expect(page).toHaveURL(/\/recruiter\/jobs/)
  await page.goto("/recruiter/shortlists")
  await expect(page).toHaveURL(/\/recruiter\/shortlists/)
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})

test("college journey: login, view students & analytics, logout", async ({ page }) => {
  await login(page, collegeEmail, collegePassword)
  await expect(page).toHaveURL(/\/college\/dashboard/)
  await page.goto("/college/students")
  await expect(page).toHaveURL(/\/college\/students/)
  await page.goto("/college/analytics")
  await expect(page).toHaveURL(/\/college\/analytics/)
  await page.goto("/logout")
  await expect(page).toHaveURL(/\/(login)?$/)
})
