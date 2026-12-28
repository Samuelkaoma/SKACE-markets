"use client"

import { Flag } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Field, SubmitButton } from "@/components/dashboard/primitives"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import type { PostKind } from "@/lib/types"

export function ReportButton({ kind, id, what }: { kind: PostKind; id: string; what: string }) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await run("/api/reports", { kind, id, reason }, "Thank you. An admin will look at it.")) setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground" aria-label={`Report ${what}`}>
          <Flag />
          Report
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report {what}</DialogTitle>
          <DialogDescription>An admin sees this. The person you report is not told who sent it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="What is wrong with it?" hint="At least 10 characters.">
            {(fieldId) => (
              <Textarea
                id={fieldId}
                required
                minLength={10}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </Field>
          <SubmitButton pending={pending}>Send report</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}
