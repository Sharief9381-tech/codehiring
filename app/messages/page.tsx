"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { MessageSquare, Send, Archive, VolumeX, ArrowLeft, Search, Check, X, AlertTriangle } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { RecruitmentSafetyBanner } from "@/frontend/components/safety/safety-banner"
import { ReportDialog } from "@/frontend/components/safety/report-dialog"

interface Conversation {
  conversationId: string
  participants: string[]
  requestStatus: string
  lastMessagePreview?: string
  lastMessageAt?: string
  archivedBy?: string[]
  mutedBy?: string[]
}

interface Message {
  senderId: string
  body: string
  warnings?: string[]
  createdAt: string
}

export default function MessagesPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [search, setSearch] = useState("")
  const [draft, setDraft] = useState("")
  const [recipientId, setRecipientId] = useState("")
  const [error, setError] = useState("")
  const [warnings, setWarnings] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  const loadConversations = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/safety/messages")
      if (res.ok) {
        const data = await res.json()
        setConversations(Array.isArray(data.conversations) ? data.conversations : [])
      }
    } finally {
      setLoading(false)
    }
  }

  const loadThread = async (conversationId: string) => {
    setActiveId(conversationId)
    setError("")
    const q = search.trim() ? `&q=${encodeURIComponent(search.trim())}` : ""
    const res = await fetch(`/api/safety/messages?conversationId=${encodeURIComponent(conversationId)}${q}`)
    if (res.ok) {
      const data = await res.json()
      setMessages(Array.isArray(data.messages) ? data.messages : [])
    }
  }

  useEffect(() => {
    void loadConversations()
  }, [])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    const target = recipientId.trim() || "recipient"
    if (!activeId && !recipientId.trim()) {
      setError("Enter a recipient ID to start a new conversation.")
      return
    }
    setSending(true)
    setError("")
    setWarnings([])
    try {
      const res = await fetch("/api/safety/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: activeId ?? undefined,
          recipientId: target,
          body: draft.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Unable to send message.")
        return
      }
      setDraft("")
      if (Array.isArray(data.warnings) && data.warnings.length) setWarnings(data.warnings)
      void loadConversations()
      if (data.conversationId) void loadThread(data.conversationId)
    } finally {
      setSending(false)
    }
  }

  const updateConv = async (conversationId: string, action: "accept" | "reject" | "archive" | "mute") => {
    await fetch("/api/safety/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId, action }),
    })
    void loadConversations()
  }

  const filtered = conversations.filter((c) =>
    !search.trim() ||
    c.conversationId.toLowerCase().includes(search.toLowerCase()) ||
    (c.lastMessagePreview || "").toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Home
          </Link>
          <span className="text-xs text-muted-foreground">Protected in transit (TLS) &amp; access-controlled storage</span>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground inline-flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-primary" aria-hidden="true" /> Secure Messages
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              In-platform communication with anti-spam throttling, scam link checks, and block/report controls. (Not end-to-end encrypted.)
            </p>
          </div>
          <Link href="/student/settings/privacy" className="text-xs font-medium text-primary hover:underline">
            Privacy &amp; Contact Consent
          </Link>
        </div>

        <RecruitmentSafetyBanner compact />

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground"
              />
            </div>
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading conversations...</p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No conversations yet.</p>
            ) : (
              <div className="space-y-2">
                {filtered.map((c) => (
                  <div
                    key={c.conversationId}
                    onClick={() => void loadThread(c.conversationId)}
                    className={`rounded-lg border p-3 cursor-pointer transition-colors space-y-1.5 ${
                      activeId === c.conversationId ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-foreground">{c.conversationId}</span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{c.requestStatus}</span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1">{c.lastMessagePreview || "No messages yet"}</p>
                    <div className="flex items-center gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                      {c.requestStatus === "pending" && (
                        <>
                          <button type="button" onClick={() => void updateConv(c.conversationId, "accept")} className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                            <Check className="h-3 w-3" /> Accept
                          </button>
                          <button type="button" onClick={() => void updateConv(c.conversationId, "reject")} className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
                            <X className="h-3 w-3" /> Reject
                          </button>
                        </>
                      )}
                      <button type="button" aria-label="Archive" onClick={() => void updateConv(c.conversationId, "archive")} className="p-1 text-muted-foreground hover:text-foreground">
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label="Mute" onClick={() => void updateConv(c.conversationId, "mute")} className="p-1 text-muted-foreground hover:text-foreground">
                        <VolumeX className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5 flex flex-col gap-4 min-h-[420px]">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <p className="text-sm font-semibold text-foreground">
                {activeId ? `Conversation ${activeId}` : "Start a New Conversation"}
              </p>
              {activeId && (
                <ReportDialog
                  targetEntityType="conversation"
                  targetEntityId={activeId}
                  targetLabel={activeId}
                  defaultCategory="spam_message"
                  triggerLabel="Report Conversation"
                />
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto max-h-[320px]">
              {activeId && messages.length === 0 && (
                <p className="text-xs text-muted-foreground">No messages in this conversation.</p>
              )}
              {messages.map((m, i) => (
                <div key={`${m.createdAt}-${i}`} className="rounded-lg border border-border bg-secondary/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="font-mono">{m.senderId}</span>
                    <span>{new Date(m.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{m.body}</p>
                  {m.warnings && m.warnings.length > 0 && (
                    <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{m.warnings.join(" ")}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
            {warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                {warnings.join(" ")}
              </div>
            )}

            <form onSubmit={sendMessage} className="space-y-2 border-t border-border pt-3">
              {!activeId && (
                <input
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  placeholder="Authorized recipient user ID"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              )}
              <div className="flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message (never share OTPs, passwords, or payment info)..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
                <Button type="submit" disabled={sending} className="gap-1.5">
                  <Send className="h-4 w-4" aria-hidden="true" /> Send
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
