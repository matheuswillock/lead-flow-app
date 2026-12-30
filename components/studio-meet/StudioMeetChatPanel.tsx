"use client"

import { useState, type FormEvent } from "react"
import { Send, SmilePlus, X } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { getParticipantInitials } from "@/lib/studio-meet/avatar"

export const QUICK_REACTION_EMOJIS = ["👍", "❤️", "🎉", "👏", "🔥", "😂", "😮", "✅"] as const

export interface StudioMeetChatItem {
  id: string
  senderIdentity: string
  senderName: string
  avatarUrl: string | null
  message: string
  timestamp: number
  isLocal: boolean
}

export type MessageReactionsMap = Record<string, Record<string, string[]>>

interface StudioMeetChatPanelProps {
  messages: StudioMeetChatItem[]
  reactionsByMessageId: MessageReactionsMap
  chatDraft: string
  isSending: boolean
  onChatDraftChange: (value: string) => void
  onSendMessage: () => Promise<void> | void
  onToggleReaction: (messageId: string, emoji: string) => void
  onMinimize: () => void
}

export function StudioMeetChatPanel({
  messages,
  reactionsByMessageId,
  chatDraft,
  isSending,
  onChatDraftChange,
  onSendMessage,
  onToggleReaction,
  onMinimize,
}: StudioMeetChatPanelProps) {
  const [openPickerMessageId, setOpenPickerMessageId] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void onSendMessage()
  }

  return (
    <aside className="absolute inset-0 z-20 flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#202124] sm:static sm:w-80">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <span className="text-sm font-medium text-zinc-100">Mensagens na chamada</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Minimizar painel"
              onClick={onMinimize}
              className="size-9 rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Minimizar painel</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {messages.length === 0 && (
          <div className="rounded-xl bg-zinc-800/60 p-3 text-zinc-300">
            As mensagens não ficam salvas quando a reunião termina.
          </div>
        )}

        {messages.map((msg) => {
          const reactions = reactionsByMessageId[msg.id] ?? {}
          const reactionEntries = Object.entries(reactions).filter(([, users]) => users.length > 0)
          const formattedTime = new Date(msg.timestamp).toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          })

          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.isLocal ? "flex-row-reverse" : "flex-row"}`}
            >
              <Avatar className="size-7 shrink-0 border border-zinc-700">
                {msg.avatarUrl && <AvatarImage src={msg.avatarUrl} alt={msg.senderName} />}
                <AvatarFallback className="bg-zinc-700 text-[11px] font-semibold text-zinc-100">
                  {getParticipantInitials(msg.senderName)}
                </AvatarFallback>
              </Avatar>

              <div className={`flex max-w-[82%] flex-col gap-1 ${msg.isLocal ? "items-end" : "items-start"}`}>
                <div className="flex items-center gap-1.5 px-1 text-[11px] text-zinc-400">
                  <span className="font-medium text-zinc-200">{msg.senderName}</span>
                  <span>•</span>
                  <span>{formattedTime}</span>
                </div>

                <div
                  className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    msg.isLocal
                      ? "bg-primary text-primary-foreground"
                      : "bg-zinc-800 text-zinc-100"
                  }`}
                >
                  <p className="break-words">{msg.message}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1 px-0.5">
                  {reactionEntries.map(([emoji, reactors]) => (
                    <Tooltip key={emoji}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => onToggleReaction(msg.id, emoji)}
                          className="inline-flex h-6 items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 text-[11px] text-zinc-100 transition hover:border-primary/60 hover:bg-zinc-800"
                        >
                          <span>{emoji}</span>
                          <span className="font-medium text-zinc-300">{reactors.length}</span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{reactors.join(", ")}</TooltipContent>
                    </Tooltip>
                  ))}

                  <Popover
                    open={openPickerMessageId === msg.id}
                    onOpenChange={(open) => setOpenPickerMessageId(open ? msg.id : null)}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Reagir à mensagem de ${msg.senderName}`}
                            className="inline-flex size-6 items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-900/80 text-zinc-400 transition hover:border-zinc-500 hover:text-zinc-100"
                          >
                            <SmilePlus className="size-3.5" />
                          </button>
                        </PopoverTrigger>
                      </TooltipTrigger>
                      <TooltipContent>Reagir</TooltipContent>
                    </Tooltip>
                    <PopoverContent
                      side="top"
                      align={msg.isLocal ? "end" : "start"}
                      className="w-auto border-zinc-700 bg-zinc-900 p-1.5"
                    >
                      <div className="flex items-center gap-1">
                        {QUICK_REACTION_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              onToggleReaction(msg.id, emoji)
                              setOpenPickerMessageId(null)
                            }}
                            className="flex size-8 items-center justify-center rounded-md text-base transition hover:bg-zinc-800"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-zinc-800 p-3">
        <Input
          value={chatDraft}
          onChange={(e) => onChatDraftChange(e.target.value)}
          placeholder="Enviar uma mensagem"
          className="h-10 rounded-full border-zinc-700 bg-zinc-900 px-4 text-xs text-zinc-100 placeholder:text-zinc-400"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="submit"
              size="icon"
              aria-label="Enviar mensagem"
              disabled={isSending || !chatDraft.trim()}
              className="size-10 shrink-0 rounded-full"
            >
              <Send className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Enviar mensagem</TooltipContent>
        </Tooltip>
      </form>
    </aside>
  )
}
