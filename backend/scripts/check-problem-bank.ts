import { getProblem } from "../lib/problem-bank"
import { TOPIC_QUESTIONS } from "../lib/topic-questions"

const allProblems = TOPIC_QUESTIONS.flatMap(t => t.questions)
console.log("Total problems in TOPIC_QUESTIONS:", allProblems.length)

let inBank = 0, hasStdin = 0, notInBank = 0
const missing: string[] = []

for (const p of allProblems) {
  const sp = getProblem(p.title)
  if (sp) {
    inBank++
    const hasTests = sp?.testCases?.some((tc: any) => tc.stdin !== undefined && String(tc.stdin).trim() !== "")
    if (hasTests) hasStdin++
  } else {
    notInBank++
    missing.push(p.title)
  }
}

console.log("In static bank (any format):", inBank)
console.log("In static bank WITH stdin tests (NO AI needed):", hasStdin)
console.log("NOT in bank (need AI to generate):", notInBank)
console.log("\nFirst 20 missing:")
missing.slice(0, 20).forEach(t => console.log(" -", t))
