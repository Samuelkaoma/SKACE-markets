"use client"

import { useState, type FormEvent } from "react"

import { Field, RiskNotice, SubmitButton } from "@/components/dashboard/primitives"
import { Textarea } from "@/components/ui/textarea"
import { postJson } from "@/lib/client/api"
import type { ScamResult } from "@/lib/types"

export function ScamChecker() {
  const [content, setContent] = useState("")
  const [state, setState] = useState<{ pending: boolean; check?: ScamResult; error?: string }>({ pending: false })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setState({ pending: true })
    try {
      setState({ pending: false, check: await postJson<ScamResult, { content: string }>("/api/scam-check", { content }) })
    } catch (error) {
      setState({ pending: false, error: error instanceof Error ? error.message : "That did not work. Try again." })
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Paste a job offer or message" hint="It is checked and not saved.">
        {(id) => (
          <Textarea
            id={id}
            required
            minLength={8}
            maxLength={4000}
            className="min-h-32"
            placeholder="Pay a small registration fee first and we will send the contract"
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        )}
      </Field>
      <SubmitButton pending={state.pending} className="justify-self-start">Check it</SubmitButton>
      <div role="status">
        {state.error && <p className="text-sm text-red-300">{state.error}</p>}
        {state.check &&
          (state.check.level === "low" ? (
            <p className="rounded-lg border p-3 text-sm">
              No common scam wording found. That does not prove it is safe, so never pay to get a job.
            </p>
          ) : (
            <RiskNotice check={state.check} />
          ))}
      </div>
    </form>
  )
}
