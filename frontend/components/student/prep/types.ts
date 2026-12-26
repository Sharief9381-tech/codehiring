export type Path = "aptitude" | "coding" | "cs" | "company" | "communication"

export interface MCQ {
  id: number
  question: string
  options: string[]
  correct: number
  explanation: string
  topic: string
  passage?: string
}

export interface CodingQ {
  id: number
  title: string
  difficulty: string
  statement: string
  constraints: string
  example: { input: string; output: string; explanation: string }
  hints: string[]
  topic: string
}
