/**
 * Static Question Service
 * Serves MCQ questions directly from pre-built banks — NO AI needed.
 *
 * Banks available:
 *   QUANTITATIVE_BANK  — 2303 questions across Number System, Percentages,
 *                        Time & Work, Speed & Distance, Profit & Loss, etc.
 *   LOGICAL_REASONING_BANK — 2000 questions across Blood Relations, Syllogisms,
 *                           Seating Arrangement, Coding-Decoding, Puzzles, etc.
 *   COMMUNICATION_BANK — 901 questions across Grammar, Vocabulary, Comprehension,
 *                        Para Jumbles, Idioms, etc.
 *
 * Usage:
 *   const questions = getStaticQuestions({
 *     section: "quantitative",
 *     topics: ["Percentages", "Time & Work"],
 *     difficulty: "Medium",
 *     count: 15,
 *   })
 */

import { QUANTITATIVE_BANK, type AptitudeQuestion } from "@/backend/lib/quantitative-reasoning"
import { LOGICAL_REASONING_BANK } from "@/backend/lib/logical-reasoning-bank"
import { COMMUNICATION_BANK, type CommQ } from "@/backend/lib/communication-bank"

type AnyQuestion = AptitudeQuestion | CommQ

// ── Normalize a question to the MCQ format expected by the frontend ───────────
function normalize(q: AnyQuestion, idx: number) {
  return {
    id:          idx + 1,
    question:    q.question,
    options:     q.options,
    correct:     q.correct,
    explanation: q.explanation,
    topic:       q.topic,
    difficulty:  q.difficulty,
    ...(("passage" in q && q.passage) ? { passage: q.passage } : {}),
  }
}

// ── Topic aliases — map company pattern topic names to bank topic names ────────
const TOPIC_ALIASES: Record<string, string[]> = {
  // Quantitative
  "Percentages":               ["Percentages", "Percentage"],
  "Time & Work":               ["Time & Work", "Time and Work"],
  "Speed & Distance":          ["Speed & Distance", "Speed Distance Time", "Speed, Distance & Time"],
  "Profit & Loss":             ["Profit & Loss", "Profit and Loss"],
  "Number Series":             ["Number Series"],
  "Averages":                  ["Averages"],
  "Probability":               ["Probability"],
  "Permutation & Combination": ["Permutation & Combination"],
  "Simple Interest":           ["Simple Interest"],
  "Compound Interest":         ["Compound Interest", "Simple & Compound Interest"],
  "Ratio & Proportion":        ["Ratio & Proportion"],
  "Mixture & Alligation":      ["Mixture & Alligation"],
  "Number System":             ["Number System"],
  "Algebra":                   ["Algebra"],
  "Geometry":                  ["Geometry"],
  "Mensuration":               ["Mensuration"],
  "Data Interpretation":       ["Data Interpretation"],
  "Time & Distance":           ["Speed & Distance", "Speed Distance Time"],
  "SI/CI":                     ["Simple Interest", "Compound Interest"],
  "Statistics":                ["Statistics", "Data Interpretation"],
  "Financial Math":            ["Profit & Loss", "Simple Interest", "Percentages"],
  "Business Math":             ["Profit & Loss", "Percentages", "Data Interpretation"],

  // Logical Reasoning
  "Syllogisms":                ["Syllogism", "Syllogisms"],
  "Blood Relations":           ["Blood Relations"],
  "Seating Arrangement":       ["Seating Arrangement"],
  "Coding-Decoding":           ["Coding-Decoding"],
  "Puzzles":                   ["Puzzles"],
  "Directions":                ["Direction Sense"],
  "Direction Sense":           ["Direction Sense"],
  "Series Completion":         ["Number Series", "Letter Series"],
  "Series":                    ["Number Series", "Letter Series"],
  "Analogies":                 ["Analogy & Classification"],
  "Analogy":                   ["Analogy & Classification"],
  "Statement & Conclusion":    ["Statement & Conclusions"],
  "Statement & Assumption":    ["Statement & Assumptions"],
  "Statement & Assumptions":   ["Statement & Assumptions"],
  "Critical Reasoning":        ["Statement & Arguments", "Statement & Conclusions"],
  "Data Sufficiency":          ["Data Sufficiency (Logical)"],
  "Input-Output":              ["Input-Output"],
  "Deductive Reasoning":       ["Syllogism", "Statement & Conclusions"],
  "Abstract Patterns":         ["Mirror & Water Images", "Paper Folding & Cutting"],
  "Pattern Recognition":       ["Mirror & Water Images", "Analogy & Classification"],

  // Verbal / Communication
  "Reading Comprehension":     ["Reading Comprehension"],
  "Vocabulary":                ["Vocabulary"],
  "Grammar":                   ["Grammar"],
  "Para Jumbles":              ["Para Jumbles"],
  "Error Detection":           ["Error Detection"],
  "Idioms & Phrases":          ["Idioms & Phrases"],
  "Sentence Improvement":      ["Sentence Improvement"],
  "Active & Passive Voice":    ["Active & Passive Voice"],
  "Direct & Indirect Speech":  ["Direct & Indirect Speech"],
  "Fill in the Blanks":        ["Fill in the Blanks"],
  "Sentence Correction":       ["Sentence Improvement", "Error Detection"],
  "Synonyms/Antonyms":         ["Vocabulary"],
  "Synonyms":                  ["Vocabulary"],
  "Antonyms":                  ["Vocabulary"],
  "True/False":                ["Reading Comprehension"],
  "Business Grammar":          ["Grammar"],
  "Essay Writing":             ["Sentence Improvement"],
}

// ── Get the right bank for a section ─────────────────────────────────────────
function getBank(section: string): AnyQuestion[] {
  switch (section) {
    case "quantitative":
    case "advanced-aptitude":
    case "logical":
      if (section === "quantitative") return QUANTITATIVE_BANK as AnyQuestion[]
      return LOGICAL_REASONING_BANK as AnyQuestion[]

    case "verbal":
      return COMMUNICATION_BANK as AnyQuestion[]

    default:
      // For advanced-aptitude, mix quant + logical
      if (section === "advanced-aptitude") {
        return LOGICAL_REASONING_BANK as AnyQuestion[]
      }
      return QUANTITATIVE_BANK as AnyQuestion[]
  }
}

// ── Resolve topic aliases ─────────────────────────────────────────────────────
function resolveTopics(requestedTopics: string[]): string[] {
  const resolved = new Set<string>()
  for (const t of requestedTopics) {
    const aliases = TOPIC_ALIASES[t]
    if (aliases) {
      aliases.forEach(a => resolved.add(a))
    } else {
      resolved.add(t) // keep as-is
    }
  }
  return Array.from(resolved)
}

// ── Shuffle array in-place ────────────────────────────────────────────────────
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ── Main function: get static MCQ questions ───────────────────────────────────
export function getStaticQuestions(params: {
  section:    string
  topics:     string[]
  difficulty?: string
  count:      number
}): ReturnType<typeof normalize>[] {
  const { section, topics, difficulty, count } = params

  // For advanced-aptitude, use logical reasoning bank
  const bank = section === "advanced-aptitude"
    ? LOGICAL_REASONING_BANK as AnyQuestion[]
    : getBank(section)

  const resolvedTopics = resolveTopics(topics)

  // Filter by resolved topics
  let filtered = resolvedTopics.length > 0
    ? bank.filter(q => resolvedTopics.some(t =>
        q.topic.toLowerCase().includes(t.toLowerCase()) ||
        t.toLowerCase().includes(q.topic.toLowerCase())
      ))
    : bank

  // If topic filter returns too few, broaden to all bank questions
  if (filtered.length < count) {
    filtered = bank
  }

  // Filter by difficulty if specified (soft filter — don't strict-enforce)
  if (difficulty && filtered.length > count * 2) {
    const diffFiltered = filtered.filter(q =>
      q.difficulty.toLowerCase() === difficulty.toLowerCase() ||
      q.difficulty.toLowerCase().includes(difficulty.toLowerCase().split("-")[0])
    )
    if (diffFiltered.length >= count) filtered = diffFiltered
  }

  // Shuffle and slice to exact count
  const shuffled = shuffle(filtered)
  return shuffled.slice(0, count).map((q, i) => normalize(q, i))
}

// ── Check if section should use static bank (not AI) ─────────────────────────
export function isStaticSection(section: string): boolean {
  return section === "quantitative"
    || section === "advanced-aptitude"
    || section === "verbal"
    || section === "logical"
}
