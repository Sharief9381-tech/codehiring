/**
 * OpenAI client - GPT-4o-mini for fast, cost-effective question generation
 * Includes explicit timeout and clear error handling (no raw provider body leaks).
 */
import { fetchWithTimeout, isRetryableHttpStatus, retryIdempotent } from "./http-utils"

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions"
const MODEL = "gpt-4o-mini"
const OPENAI_TIMEOUT_MS = 25_000

export async function openaiChat(
  systemPrompt: string,
  userMessage: string,
  maxTokens = 4000,
): Promise<string> {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error("OPENAI_API_KEY not set")

  return retryIdempotent(
    async () => {
      const res = await fetchWithTimeout(
        OPENAI_API_URL,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: MODEL,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userMessage },
            ],
            max_tokens: maxTokens,
            temperature: 0.7,
          }),
        },
        OPENAI_TIMEOUT_MS,
        "OpenAI API",
      )

      if (!res.ok) {
        const err = new Error(`OpenAI API request failed with status ${res.status}`) as Error & { status?: number }
        err.status = res.status
        throw err
      }

      const data = await res.json()
      return data.choices?.[0]?.message?.content ?? ""
    },
    {
      retries: 1,
      baseDelayMs: 250,
      isRetryable: (err) => {
        const status = (err as { status?: number } | null)?.status
        return typeof status === "number" && isRetryableHttpStatus(status)
      },
    },
  )
}

export function isOpenAIAvailable(): boolean {
  return !!process.env.OPENAI_API_KEY
}
