/**
 * POST /api/admin/seed-problems
 * Generates and stores 100 coding problems per company in MongoDB.
 * Runs one company per request � call in a loop from the seeder script.
 * Requires an authenticated admin session.
 *
 * Body: { company: string, batchSize?: number }
 * Returns: { company, generated, total, skipped, errors }
 */

import { NextResponse } from "next/server"
import { requireAdmin } from "@/backend/lib/auth-guards"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { ALL_COMPANIES } from "@/backend/lib/companies-data"
import {
  getCompanyProblemsCollection,
  countProblemsForCompany,
} from "@/backend/lib/models/company-problem"

// -- AI caller ----------------------------------------------------------------

const GROQ_API   = "https://api.groq.com/openai/v1/chat/completions"
const OPENAI_API = "https://api.openai.com/v1/chat/completions"

async function callAI(prompt: string, maxTokens = 8000): Promise<string> {
  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch(OPENAI_API, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: maxTokens,
        }),
      })
      if (res.ok) {
        const d = await res.json()
        const t = d.choices?.[0]?.message?.content?.trim()
        if (t) return t
      }
    } catch {}
  }

  if (process.env.GROQ_API_KEY) {
    const res = await fetch(GROQ_API, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.9,
        max_tokens: maxTokens,
      }),
    })
    if (res.ok) {
      const d = await res.json()
      return d.choices?.[0]?.message?.content?.trim() ?? ""
    }
  }
  throw new Error("No AI provider available")
}

// -- Problem batch definitions ------------------------------------------------

// 100 problems = 10 batches � 10 problems each
// Each batch targets different patterns to ensure full coverage
const PATTERN_BATCHES: Record<string, string[][]> = {
  "Product": [
    ["Two Pointers", "Sliding Window", "Hash Map", "Stack", "Queue"],
    ["Binary Search", "Merge Sort", "Quick Select", "Heap", "Trie"],
    ["BFS", "DFS", "Topological Sort", "Union Find", "Shortest Path"],
    ["Dynamic Programming", "Memoization", "Tabulation", "Greedy", "Divide and Conquer"],
    ["Tree DFS", "Tree BFS", "BST Operations", "Segment Tree", "Binary Indexed Tree"],
    ["Linked List", "Two Pointer LL", "Fast-Slow Pointer", "Reverse LL", "Cycle Detection"],
    ["Backtracking", "Permutations", "Subsets", "Combinations", "N-Queens"],
    ["String Manipulation", "KMP Pattern", "Rabin Karp", "Palindrome", "Anagram"],
    ["Bit Manipulation", "XOR Tricks", "Bit Counting", "Power of Two", "Bitmasking"],
    ["Math & Number Theory", "Prime Sieve", "GCD/LCM", "Modular Arithmetic", "Probability"],
  ],
  "IT Services": [
    ["Array Traversal", "Two Pointers", "Sorting", "Binary Search", "Hash Map"],
    ["String Manipulation", "Palindrome", "Anagram", "String Compression", "Pattern Matching"],
    ["Stack", "Queue", "Min Stack", "Balanced Brackets", "Evaluate Expression"],
    ["Linked List", "Reverse LL", "Merge Sorted LL", "Cycle Detection", "Middle Node"],
    ["Tree DFS", "Tree BFS", "Inorder Traversal", "Level Order", "Path Sum"],
    ["Dynamic Programming", "Fibonacci", "Climbing Stairs", "House Robber", "LCS"],
    ["Math", "Factorial", "Fibonacci", "GCD", "Prime Check"],
    ["Bit Manipulation", "Count Bits", "Single Number", "Power of Two", "XOR"],
    ["Greedy", "Activity Selection", "Fractional Knapsack", "Interval Scheduling", "Gas Station"],
    ["Recursion", "Tower of Hanoi", "Permutations", "Subsets", "Generate Parentheses"],
  ],
  "Startups": [
    ["Sliding Window", "Two Pointers", "Hash Map", "Prefix Sum", "Counting"],
    ["BFS", "DFS", "Graph Cycle", "Connected Components", "Flood Fill"],
    ["Dynamic Programming", "LIS", "LCS", "Edit Distance", "Knapsack"],
    ["Heap", "Priority Queue", "Top K Elements", "Median Stream", "Merge K Lists"],
    ["Design", "LRU Cache", "LFU Cache", "Rate Limiter", "Time-Based Store"],
    ["Binary Search", "Rotated Array", "Search Matrix", "Find Peak", "Capacity Planning"],
    ["Tree", "BST", "Trie", "Segment Tree", "Range Query"],
    ["String", "Longest Substring", "Regex Matching", "Word Break", "String Encoding"],
    ["Math", "Probability", "Combinatorics", "Number Theory", "Geometry"],
    ["Backtracking", "Combination Sum", "Sudoku", "Word Search", "Knight Tour"],
  ],
  "BFSI": [
    ["Arrays", "Sorting", "Binary Search", "Two Pointers", "Sliding Window"],
    ["Dynamic Programming", "Stock Trading", "Max Profit", "Transaction Limits", "Portfolio"],
    ["Graphs", "BFS", "DFS", "Shortest Path", "Network Flow"],
    ["String Processing", "Transaction Parsing", "Data Validation", "Format Conversion", "Encoding"],
    ["Math & Finance", "Compound Interest", "Probability", "Statistics", "Risk Calculation"],
    ["Design", "System Design", "Database Design", "Cache", "Queue Systems"],
    ["Trees", "BST", "Heap", "Priority Queue", "Order Book"],
    ["Hash Map", "Frequency Count", "Grouping", "Aggregation", "Deduplication"],
    ["Recursion", "Backtracking", "Permutations", "Combinations", "Subset Sum"],
    ["Bit Manipulation", "Bit Tricks", "Number Systems", "Overflow Detection", "Fast Math"],
  ],
  "Consulting": [
    ["Arrays", "Sorting", "Searching", "Frequency Count", "Statistics"],
    ["String", "Parsing", "Formatting", "Validation", "Transformation"],
    ["Math", "Percentages", "Ratios", "Averages", "Business Calculations"],
    ["Data Structures", "Stack", "Queue", "HashMap", "LinkedList"],
    ["Basic DP", "Memoization", "Simple Greedy", "Optimization", "Decision Trees"],
    ["Sorting Algorithms", "Merge Sort", "Quick Sort", "Count Sort", "Radix Sort"],
    ["Matrix Operations", "2D Array", "Spiral", "Rotation", "Transpose"],
    ["Recursion", "Divide & Conquer", "Fibonacci", "Factorial", "Power"],
    ["Graph Basics", "BFS", "DFS", "Connected Components", "Topological Sort"],
    ["Number Theory", "Prime", "GCD", "LCM", "Modular Arithmetic"],
  ],
  "Core Engg": [
    ["Bit Manipulation", "Bitwise Ops", "Shift Operations", "Flags", "Bitmask"],
    ["Arrays and Pointers", "Memory Simulation", "Buffer Operations", "Circular Array", "Ring Buffer"],
    ["Sorting and Searching", "Binary Search", "Merge Sort", "Quick Sort", "Heap Sort"],
    ["String Processing", "Tokenization", "Parsing", "Pattern Matching", "Encoding"],
    ["Data Structures", "Linked List", "Stack", "Queue", "Tree"],
    ["Math", "Integer Overflow", "Fixed Point Arithmetic", "Precision", "Number Conversion"],
    ["Recursion", "Tail Recursion", "Divide and Conquer", "Memoization", "Iteration"],
    ["Graph Algorithms", "BFS", "DFS", "Shortest Path", "MST"],
    ["Dynamic Programming", "Subsequence", "Knapsack", "Coin Change", "Path Count"],
    ["System Patterns", "Producer Consumer", "State Machine", "Event Driven", "Rate Limiting"],
  ],
  "Telecom": [
    ["Arrays", "Sorting", "Binary Search", "Two Pointers", "Sliding Window"],
    ["Graphs", "BFS", "DFS", "Network Routing", "Shortest Path"],
    ["String Processing", "Protocol Parsing", "Data Encoding", "Network Packets", "Format Conversion"],
    ["Math and Statistics", "Bandwidth Calculation", "Frequency", "Error Rate", "Signal Math"],
    ["Data Structures", "Stack", "Queue", "Hash Map", "Priority Queue"],
    ["Dynamic Programming", "Optimization", "Path Finding", "Load Balancing", "Routing"],
    ["Bit Manipulation", "Bit Packing", "Checksums", "Error Detection", "Bitmask"],
    ["Design", "Network Topology", "Fault Tolerance", "Caching", "Queue Systems"],
    ["Recursion", "Tree Traversal", "Hierarchical Structures", "Divide and Conquer", "Backtracking"],
    ["Number Theory", "Binary Arithmetic", "Number Conversion", "Modular Math", "Hash Functions"],
  ],
  "FMCG": [
    ["Arrays", "Sorting", "Searching", "Data Analysis", "Statistics"],
    ["String", "Parsing", "Formatting", "Product SKU", "Category Processing"],
    ["Math", "Business Calculations", "Market Share", "Growth Rate", "Revenue Optimization"],
    ["Hash Map", "Frequency Count", "Sales Grouping", "Category Aggregation", "Inventory"],
    ["Dynamic Programming", "Profit Optimization", "Resource Allocation", "Planning", "Scheduling"],
    ["Greedy", "Route Optimization", "Stock Management", "Cost Minimization", "Delivery Planning"],
    ["Priority Queue", "Sales Ranking", "Product Sorting", "Market Ordering", "Heap"],
    ["Graph Basics", "Supply Chain", "Distribution Network", "Logistics Routing", "BFS"],
    ["Data Structures", "Stack", "Queue", "LinkedList", "Sets"],
    ["Recursion", "Category Hierarchies", "Product Trees", "Divide and Conquer", "Tree Traversal"],
  ],
  "Pharma": [
    ["Arrays", "Data Analysis", "Statistics", "Sorting", "Searching"],
    ["String", "Molecular Sequences", "Drug Names", "Pattern Matching", "Encoding"],
    ["Math and Statistics", "Dosage Calculations", "Probability", "Distribution", "Sampling"],
    ["Hash Map", "Drug Interactions", "Patient Records", "Medication Tracking", "Lookup"],
    ["Dynamic Programming", "Treatment Optimization", "Dosage Scheduling", "Cost Analysis", "Resource Allocation"],
    ["Graph Algorithms", "Interaction Networks", "Pathway Analysis", "BFS", "DFS"],
    ["Priority Queue", "Patient Triage", "Drug Efficacy Ranking", "Sorting", "Heap"],
    ["Binary Search", "Clinical Search", "Patient Lookup", "Drug Database", "Index"],
    ["Recursion", "Classification Trees", "Decision Trees", "Divide and Conquer", "Backtracking"],
    ["Simulation", "Clinical Trial Simulation", "Patient Flow", "Treatment Paths", "Monte Carlo"],
  ],
  "EV/Auto": [
    ["Bit Manipulation", "Embedded Systems", "Flag Registers", "Bitmask", "Protocol Bits"],
    ["Graphs", "Route Optimization", "Charging Network", "BFS Dijkstra", "Path Planning"],
    ["Arrays", "Sensor Data", "Battery Cells", "Temperature Array", "Voltage Readings"],
    ["Dynamic Programming", "Range Optimization", "Energy Management", "Route Planning", "Scheduling"],
    ["Math", "Battery Calculations", "Energy Conversion", "Physics Formulas", "Efficiency"],
    ["Simulation", "Driving Simulation", "Battery Drain", "Charge Cycles", "Vehicle Dynamics"],
    ["Binary Search", "Threshold Detection", "Optimal Speed", "Charging Level", "Sensor Calibration"],
    ["Stack and Queue", "Command Queue", "Event Processing", "Real Time Systems", "FIFO LIFO"],
    ["String", "CAN Bus Messages", "Protocol Parsing", "Diagnostic Codes", "Data Logging"],
    ["Recursion", "Circuit Analysis", "System Hierarchy", "Component Trees", "Divide and Conquer"],
  ],
  "Defence": [
    ["Math", "Engineering Calculations", "Physics", "Signal Processing", "Trigonometry"],
    ["Arrays", "Sensor Data", "Radar Processing", "Target Tracking", "Telemetry"],
    ["Graphs", "Network Topology", "Mission Planning", "Route Optimization", "Communication Links"],
    ["Dynamic Programming", "Resource Allocation", "Mission Optimization", "Logistics", "Scheduling"],
    ["Bit Manipulation", "Binary Protocols", "Data Encoding", "Security", "Checksums"],
    ["String", "Command Processing", "Code Decoding", "Protocol Parsing", "Log Analysis"],
    ["Priority Queue", "Mission Criticality", "Resource Ranking", "Timeline", "Heap"],
    ["Binary Search", "Target Acquisition", "Signal Detection", "Range Finding", "Optimal Parameters"],
    ["Simulation", "Ballistics Simulation", "Navigation", "Systems Testing", "Scenario Planning"],
    ["Recursion", "Hierarchical Systems", "Tree Structures", "Divide and Conquer", "Decision Trees"],
  ],
  "Default": [
    ["Arrays", "Two Pointers", "Sliding Window", "Prefix Sum", "Hash Map"],
    ["Strings", "Palindrome", "Anagram", "Reversal", "Parsing"],
    ["Sorting", "Binary Search", "Merge", "Quick Sort", "Counting Sort"],
    ["Linked List", "Reversal", "Cycle", "Merge", "Nth From End"],
    ["Trees", "BFS", "DFS", "BST", "Path Sum"],
    ["Dynamic Programming", "Fibonacci", "LCS", "Knapsack", "Coin Change"],
    ["Graphs", "BFS", "DFS", "Connected Components", "Topological Sort"],
    ["Stack & Queue", "Min Stack", "Brackets", "Monotonic Stack", "Sliding Window Max"],
    ["Math", "Prime", "GCD", "Bit Manipulation", "Number Theory"],
    ["Backtracking", "Subsets", "Permutations", "Combinations", "N-Queens"],
  ],
}

function getBatches(category: string) {
  return PATTERN_BATCHES[category] ?? PATTERN_BATCHES["Default"]
}

// -- Prompt builder ------------------------------------------------------------

function buildBatchPrompt(
  companyName: string,
  category: string,
  patterns: string[],
  batchNum: number,
  totalBatches: number,
  existingTitles: string[]
): string {
  const difficultyMap: Record<string, string> = {
    "Product":    "2 Easy, 4 Medium, 4 Hard",
    "IT Services":"5 Easy, 4 Medium, 1 Hard",
    "Startups":   "2 Easy, 5 Medium, 3 Hard",
    "BFSI":       "3 Easy, 5 Medium, 2 Hard",
    "Consulting": "6 Easy, 3 Medium, 1 Hard",
    "Core Engg":  "3 Easy, 5 Medium, 2 Hard",
    "Telecom":    "3 Easy, 5 Medium, 2 Hard",
    "FMCG":       "6 Easy, 3 Medium, 1 Hard",
    "Pharma":     "4 Easy, 4 Medium, 2 Hard",
    "EV/Auto":    "2 Easy, 5 Medium, 3 Hard",
    "Defence":    "2 Easy, 4 Medium, 4 Hard",
  }
  const diffDist = difficultyMap[category] ?? "4 Easy, 4 Medium, 2 Hard"

  // Industry-specific framing for authentic problems
  const contextMap: Record<string, string> = {
    "Product":    `Tech product company. Frame problems around real product features � search, recommendations, messaging, feeds, APIs.`,
    "IT Services":`IT services company hiring freshers for client delivery. Problems should be straightforward, solvable in 15-20 minutes with basic DSA.`,
    "Startups":   `High-growth startup. Frame around real business scenarios: food delivery, ride sharing, fintech transactions, e-commerce. Optimize for scale.`,
    "BFSI":       `Banking and financial services. Frame around transactions, portfolios, interest calculations, risk scoring, account management. Precision is critical.`,
    "Consulting": `Consulting/analytics firm. Focus on data manipulation, business logic, statistical calculations. Clean and readable code valued.`,
    "Core Engg":  `Core engineering (automotive/manufacturing). Problems involve systems programming, bit manipulation, memory management, algorithms for real-time systems.`,
    "Telecom":    `Telecom company. Problems involve network routing, signal processing, packet switching, protocol handling, bandwidth optimization.`,
    "FMCG":       `Consumer goods company. Problems involve supply chain management, distribution networks, sales analytics, inventory optimization.`,
    "Pharma":     `Pharmaceutical company. Problems involve clinical data processing, drug interaction detection, patient management, scientific data analysis.`,
    "EV/Auto":    `Electric vehicle company. Problems involve battery optimization, route planning, sensor data processing, embedded systems logic.`,
    "Defence":    `Defence/space organization. Problems involve navigation algorithms, signal processing, resource allocation, engineering mathematics.`,
  }
  const context = contextMap[category] ?? `Technology company. Standard software engineering assessment.`

  // Constraint sizes appropriate to difficulty level
  const constraintMap: Record<string, string> = {
    "Product":    "Arrays: 1<=n<=10^5 for Easy/Medium, 1<=n<=10^6 for Hard",
    "IT Services":"Arrays: 1<=n<=10^4, Strings: 1<=s.length<=500",
    "Startups":   "Arrays: 1<=n<=10^5, Graphs: 1<=V<=10^4",
    "BFSI":       "Arrays: 1<=n<=10^5, Values: financial range",
    "Consulting": "Arrays: 1<=n<=10^3, Keep constraints simple",
    "Core Engg":  "Arrays: 1<=n<=10^5, Integers: 32-bit range",
    "Telecom":    "Networks: 1<=nodes<=10^4, Arrays: 1<=n<=10^5",
    "FMCG":       "Arrays: 1<=n<=10^3, Simple integer values",
    "Pharma":     "Records: 1<=n<=10^4, Numeric values in medical range",
    "EV/Auto":    "Arrays: 1<=n<=10^5, Physics values",
    "Defence":    "Arrays: 1<=n<=10^5, Technical precision required",
  }
  const constraints = constraintMap[category] ?? "Standard constraints appropriate to difficulty"

  const avoidList = existingTitles.length > 0
    ? `\nALREADY GENERATED � DO NOT REPEAT ANY OF THESE: ${existingTitles.slice(-25).join(" | ")}`
    : ""

  return `You are the CodeHiring AI model. Your task: generate 10 ORIGINAL coding assessment problems for ${companyName}'s campus OA.

COMPANY: ${companyName} (${category})
INDUSTRY CONTEXT: ${context}
BATCH: ${batchNum} of ${totalBatches}
${avoidList}

PATTERNS TO COVER (one problem per pattern): ${patterns.join(", ")}

DIFFICULTY DISTRIBUTION: ${diffDist}
CONSTRAINT SIZES: ${constraints}

STRICT RULES:
1. Each problem uses a DIFFERENT pattern � no repeats within this batch
2. Problems must authentically reflect how ${companyName} asks questions in real campus OA
3. Use ${category} industry scenarios to frame the problems (not generic "Given array..." every time)
4. Every example must have CORRECT input/output � verify manually before including
5. Constraints must match the difficulty: Easy=small, Hard=large
6. At least 2 examples per problem covering different cases
7. Hints should guide the student toward the optimal O(n) or O(n log n) approach
8. Problems must be ORIGINAL � inspired by real patterns, not copied from LeetCode

Return ONLY a valid JSON array. No markdown. No code fences. No explanation. Nothing before or after the []:
[
  {
    "title": "Specific descriptive problem title",
    "difficulty": "Easy|Medium|Hard",
    "pattern": "Exact pattern name from the list above",
    "topic": "Specific algorithm or data structure used",
    "statement": "Complete problem statement: what is given, what to return, all edge cases",
    "constraints": "n == nums.length\\n1 <= n <= 10^5\\n-10^9 <= nums[i] <= 10^9",
    "examples": [
      { "input": "specific example input", "output": "correct output", "explanation": "step by step reasoning" },
      { "input": "different input covering edge case", "output": "correct output", "explanation": "why" }
    ],
    "hints": ["Key algorithmic insight", "Important edge case to handle"],
    "tags": ["${companyName.toLowerCase().replace(/\s+/g, "-")}", "pattern-slug", "difficulty-lowercase"]
  }
]`
}

// -- Main handler -------------------------------------------------------------

export async function POST(req: Request) {
  const { response } = await requireAdmin()
  if (response) return response

  const rl = await rateLimitDistributed(getIP(req), "admin-seed-problems", 10, 60 * 60 * 1000)
  if (!rl.allowed) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } })

  const body = await req.json()
  const companyId: string = body.company ?? ""
  const targetCount = Math.min(body.targetCount ?? 100, 100)

  if (!companyId) {
    return NextResponse.json({ error: "company required" }, { status: 400 })
  }

  const co = ALL_COMPANIES.find(c => c.id === companyId)
  if (!co) return NextResponse.json({ error: "Unknown company" }, { status: 400 })

  const col = await getCompanyProblemsCollection()
  const existing = await countProblemsForCompany(companyId)

  if (existing >= targetCount) {
    return NextResponse.json({
      company: companyId,
      generated: 0,
      total: existing,
      skipped: true,
      message: `Already has ${existing} problems`,
    })
  }

  const needed = targetCount - existing
  const batches = getBatches(co.category)
  const batchSize = 10
  const batchesNeeded = Math.ceil(needed / batchSize)

  // Fetch existing titles to avoid duplicates
  const existingDocs = await col
    .find({ company: companyId }, { projection: { title: 1 } })
    .toArray()
  const existingTitles = existingDocs.map(d => d.title)

  let generated = 0
  const errors: string[] = []
  const batchId = `batch_${Date.now()}`

  for (let i = 0; i < batchesNeeded; i++) {
    const batchPatterns = batches[i % batches.length]
    const prompt = buildBatchPrompt(
      co.name,
      co.category,
      batchPatterns,
      i + 1,
      batchesNeeded,
      [...existingTitles]
    )

    try {
      const raw = await callAI(prompt, 6000)
      const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
      const parsed: any[] = JSON.parse(cleaned)

      if (!Array.isArray(parsed)) throw new Error("Expected array")

      const docs = parsed.slice(0, batchSize).map(p => ({
        company: co.id,
        companyName: co.name,
        category: co.category,
        title: p.title ?? "Untitled",
        difficulty: (["Easy","Medium","Hard"].includes(p.difficulty) ? p.difficulty : "Medium") as any,
        pattern: p.pattern ?? batchPatterns[0],
        topic: p.topic ?? p.pattern ?? "",
        statement: p.statement ?? p.description ?? "",
        constraints: p.constraints ?? "",
        examples: Array.isArray(p.examples) ? p.examples : [],
        hints: Array.isArray(p.hints) ? p.hints : [],
        tags: Array.isArray(p.tags) ? p.tags : [co.id, p.difficulty?.toLowerCase() ?? "medium"],
        createdAt: new Date(),
        generatedBy: "groq" as const,
        batchId,
      }))

      // Dedup within this batch
      const newTitles = new Set(existingTitles)
      const deduped = docs.filter(d => {
        if (newTitles.has(d.title)) return false
        newTitles.add(d.title)
        return true
      })

      if (deduped.length > 0) {
        await col.insertMany(deduped, { ordered: false }).catch(() => {})
        existingTitles.push(...deduped.map(d => d.title))
        generated += deduped.length
      }

      // Small delay to respect rate limits
      await new Promise(r => setTimeout(r, 500))

    } catch (err: any) {
      errors.push(`Batch ${i + 1}: ${err.message}`)
    }

    if (generated >= needed) break
  }

  const total = await countProblemsForCompany(companyId)
  return NextResponse.json({ company: companyId, generated, total, errors, batchId })
}

// GET � check progress for all companies
export async function GET() {
  const { response } = await requireAdmin()
  if (response) return response

  const { getGenerationProgress } = await import("@/backend/lib/models/company-problem")
  const progress = await getGenerationProgress()

  const total = Object.values(progress).reduce((a, b) => a + b, 0)
  const companiesComplete = Object.values(progress).filter(n => n >= 100).length
  const companiesPending = ALL_COMPANIES.filter(c => (progress[c.id] ?? 0) < 100).map(c => ({
    id: c.id,
    name: c.name,
    count: progress[c.id] ?? 0,
    needed: Math.max(0, 100 - (progress[c.id] ?? 0)),
  }))

  return NextResponse.json({
    totalProblems: total,
    targetProblems: ALL_COMPANIES.length * 100,
    companiesComplete,
    companiesTotal: ALL_COMPANIES.length,
    percentComplete: Math.round((total / (ALL_COMPANIES.length * 100)) * 100),
    companiesPending: companiesPending.slice(0, 20),
  })
}
