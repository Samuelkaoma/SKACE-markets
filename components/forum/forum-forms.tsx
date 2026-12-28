"use client"

import { ThumbsUp } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

import { Field, Panel, PanelTitle, SubmitButton } from "@/components/dashboard/primitives"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { useFields } from "@/hooks/use-fields"

export function NewTopicForm({ boardId }: { boardId: string }) {
  const router = useRouter()
  const { run, pending } = useAction()
  const { fields, bind } = useFields({ title: "", body: "" })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const topic = await run<{ id: string }>("/api/forum/topics", { ...fields, boardId }, "Your topic is posted.")
    if (topic) router.push(`/forum/topic/${topic.id}`)
  }

  return (
    <Panel>
      <PanelTitle hint="Everyone can read this. Never post phone numbers, addresses or codes.">Start a topic</PanelTitle>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Title">
          {(id) => <Input id={id} required minLength={8} maxLength={120} {...bind("title")} />}
        </Field>
        <Field label="Message" hint="At least 16 characters.">
          {(id) => <Textarea id={id} required minLength={16} maxLength={5000} className="min-h-32" {...bind("body")} />}
        </Field>
        <SubmitButton pending={pending} className="justify-self-start">Post topic</SubmitButton>
      </form>
    </Panel>
  )
}

const REPLY_BOX = "reply-box"

export function ReplyForm({ topicId }: { topicId: string }) {
  const router = useRouter()
  const { run, pending } = useAction()
  const [body, setBody] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const reply = await run<{ page: number }>("/api/forum/replies", { topicId, body }, "Your reply is posted.")
    if (!reply) return
    setBody("")
    router.push(`/forum/topic/${topicId}?page=${reply.page}`)
  }

  return (
    <Panel>
      <form onSubmit={submit} className="grid gap-3">
        <label htmlFor={REPLY_BOX} className="font-semibold">Reply</label>
        <Textarea
          id={REPLY_BOX}
          required
          minLength={2}
          maxLength={5000}
          className="min-h-28"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <SubmitButton pending={pending} className="justify-self-start">Post reply</SubmitButton>
      </form>
    </Panel>
  )
}

export function QuoteButton({ author, body }: { author: string; body: string }) {
  const quote = () => {
    const box = document.getElementById(REPLY_BOX) as HTMLTextAreaElement | null
    if (!box) return
    // Quoted lines of the post itself are dropped, so quotes do not pile up.
    const lines = body.split("\n").filter((line) => !line.startsWith("> ")).join("\n").trim().slice(0, 500)
    const text = `> ${author} wrote:\n${lines.split("\n").map((line) => `> ${line}`).join("\n")}\n\n`
    box.focus()
    box.setRangeText(text, box.value.length, box.value.length, "end")
    box.dispatchEvent(new Event("input", { bubbles: true }))
  }

  return <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={quote}>Quote</Button>
}

export function ThanksButton({ postId, thanked }: { postId: string; thanked: boolean }) {
  const { run, pending } = useAction()

  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-muted-foreground"
      disabled={pending || thanked}
      onClick={() => void run("/api/forum/thanks", { postId }, "Thanks sent.")}
    >
      <ThumbsUp />
      {thanked ? "Thanked" : "Thank"}
    </Button>
  )
}
