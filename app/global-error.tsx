"use client"

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-neutral-950 text-neutral-100 px-6">
        <main role="alert" className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-bold">Application error</h1>
          <p className="text-sm text-neutral-400">
            CodeHiring ran into an unexpected problem. Please retry.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-400"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
