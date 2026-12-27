"use client"

/**
 * AI Voice Communication Coach
 * Tabs: Voice Chat | Practice & Feedback | Mock Interview
 * Each tab delegates to the dedicated component — no duplicate logic here.
 */

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, MessageSquare, Target, Users } from "lucide-react"
import { VoiceConversation }      from "@/frontend/components/student/voice-conversation"
import { VoiceCoach }             from "@/frontend/components/student/voice-coach"

export default function CommunicationCoachPage() {
  const router = useRouter()
  const [tab, setTab] = useState<"chat" | "practice" | "interview">("chat")

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-4 pt-6 pb-8 scroll-mt-20">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => router.back()}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
          </button>
        </div>

        {/* Tab bar */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl mb-5 bg-muted/40 border border-border">
          {[
            { id: "chat"      as const, Icon: MessageSquare, label: "Voice Chat",     desc: "Free conversation" },
            { id: "practice"  as const, Icon: Target,        label: "Practice",       desc: "Question + feedback" },
            { id: "interview" as const, Icon: Users,         label: "Mock Interview", desc: "Live session" },
          ].map(t => {
            const TabIcon = t.Icon
            const active = tab === t.id
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors text-center border ${
                  active
                    ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/35"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}>
                <p className="inline-flex items-center justify-center gap-1.5">
                  <TabIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.label}</span>
                </p>
                <p className="text-xs opacity-70 font-normal mt-0.5">{t.desc}</p>
              </button>
            )
          })}
        </div>

        {/* Voice Chat — ChatGPT-style orb */}
        {tab === "chat" && <VoiceConversation />}

        {/* Practice — uses VoiceCoach in practice mode */}
        {tab === "practice" && <VoiceCoach defaultMode="practice" />}

        {/* Mock Interview — uses VoiceCoach in interview mode */}
        {tab === "interview" && <VoiceCoach defaultMode="interview" />}

      </div>
    </div>
  )
}
