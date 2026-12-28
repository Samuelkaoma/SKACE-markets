"use client"

import { Check, Star } from "lucide-react"
import { useState, type FormEvent } from "react"

import {
  ConfirmButton,
  Field,
  Pill,
  SubmitButton,
} from "@/components/dashboard/primitives"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { formatMoney } from "@/lib/money"
import type { HireView } from "@/lib/server/dashboard-service"
import { cn } from "@/lib/utils"

type Viewer = "employer" | "freelancer"

const STEPS = ["Hired", "Money held", "Work sent", "Paid"]

function stepsDone(hire: HireView) {
  return [
    true,
    hire.escrow !== null,
    hire.submittedAt !== null || hire.status === "completed",
    hire.escrow?.status === "RELEASED",
  ]
}

function Progress({ hire }: { hire: HireView }) {
  const done = stepsDone(hire)

  return (
    <ol className="grid grid-cols-4 gap-2">
      {STEPS.map((step, index) => (
        <li key={step} className="text-xs">
          <span className={cn("block h-1 rounded-full", done[index] ? "bg-primary" : "bg-secondary")} />
          <span
            className={cn(
              "mt-2 flex items-center gap-1",
              done[index] ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {done[index] && <Check className="size-3 shrink-0 text-primary" aria-hidden />}
            {step}
            <span className="sr-only">{done[index] ? "(done)" : "(not done)"}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function StatusPill({ hire }: { hire: HireView }) {
  if (hire.escrow?.status === "DISPUTED") return <Pill tone="warn">In dispute</Pill>
  if (hire.escrow?.status === "REFUNDED") return <Pill tone="bad">Refunded</Pill>
  if (hire.escrow?.status === "RELEASED") return <Pill tone="good">Paid</Pill>
  if (hire.escrow?.status === "LOCKED") return <Pill tone="good">Money held</Pill>
  return <Pill tone="warn">Not funded</Pill>
}

function DisputeForm({ hireId, onClose }: { hireId: string; onClose: () => void }) {
  const { run, pending } = useAction()
  const [reason, setReason] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await run("/api/disputes", { hireId, reason }, "Problem reported. An admin will decide.")) onClose()
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border p-4">
      <Field label="What went wrong?" hint="At least 16 characters. The money stays held until an admin decides.">
        {(id) => (
          <Textarea
            id={id}
            required
            autoFocus
            minLength={16}
            maxLength={2000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </Field>
      <div className="flex gap-2">
        <SubmitButton pending={pending}>Send to admin</SubmitButton>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function SubmitWorkForm({ hireId }: { hireId: string }) {
  const { run, pending } = useAction()
  const [completionSummary, setSummary] = useState("")

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run("/api/hires/submit", { hireId, completionSummary }, "Work sent for approval.")
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <Field label="What did you finish?" hint="At least 16 characters. Mention any proof, such as photos or signoff.">
        {(id) => (
          <Textarea
            id={id}
            required
            minLength={16}
            maxLength={2000}
            value={completionSummary}
            onChange={(event) => setSummary(event.target.value)}
          />
        )}
      </Field>
      <SubmitButton pending={pending} className="justify-self-start">
        Send work for approval
      </SubmitButton>
    </form>
  )
}

const RATING_WORDS = ["", "Poor", "Below expectations", "Fine", "Good", "Excellent"]

function ReviewForm({ hireId, subject }: { hireId: string; subject: string }) {
  const { run, pending } = useAction()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState("")

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run("/api/reviews", { hireId, rating, comment }, `Your review of ${subject} is posted.`)
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
      <fieldset>
        <legend className="text-sm font-medium">How was working with {subject}?</legend>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <label key={value} className="cursor-pointer rounded-md p-1 has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <input
                type="radio"
                name={`rating-${hireId}`}
                required
                value={value}
                checked={rating === value}
                onChange={() => setRating(value)}
                className="sr-only"
              />
              <span className="sr-only">
                {value} out of 5, {RATING_WORDS[value]}
              </span>
              <Star
                aria-hidden
                className={cn(
                  "size-7 transition-[scale,color] duration-150 ease-out hover:scale-110 active:scale-95 motion-reduce:transition-none",
                  value <= rating ? "fill-amber-300 text-amber-300" : "text-muted-foreground/50",
                )}
              />
            </label>
          ))}
          <span className="ml-2 text-sm text-muted-foreground" aria-hidden>
            {RATING_WORDS[rating]}
          </span>
        </div>
      </fieldset>
      <Field label="Your review" hint="At least 12 characters. It is shown to others and cannot be changed.">
        {(id) => (
          <Textarea
            id={id}
            required
            minLength={12}
            maxLength={1000}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        )}
      </Field>
      <SubmitButton pending={pending} className="justify-self-start">
        Post review
      </SubmitButton>
    </form>
  )
}

function EmployerMoney({ hire }: { hire: HireView }) {
  const { run, pending } = useAction()
  const amount = formatMoney(hire.amount)

  if (!hire.escrow) {
    return (
      <ConfirmButton
        title={`Hold ${amount} for this job?`}
        description={`${amount} leaves your wallet and is held until you accept the work from ${hire.freelancerName}. If there is a problem, an admin decides who gets it.`}
        confirmLabel={`Hold ${amount}`}
        onConfirm={() => void run("/api/escrows/fund", { hireId: hire.id }, `${amount} is now held in escrow.`)}
        pending={pending}
      >
        Fund escrow
      </ConfirmButton>
    )
  }

  const submitted = hire.status === "submitted"

  return (
    <ConfirmButton
      variant={submitted ? "default" : "outline"}
      title={`Pay ${hire.freelancerName} ${amount}?`}
      description={`${submitted ? "" : "The work has not been sent yet. "}This pays ${amount} for ${hire.jobTitle} and cannot be undone.`}
      confirmLabel={`Pay ${amount}`}
      onConfirm={() =>
        void run("/api/escrows/release", { hireId: hire.id }, `${amount} paid to ${hire.freelancerName}.`)
      }
      pending={pending}
    >
      {submitted ? "Accept work and pay" : "Pay early"}
    </ConfirmButton>
  )
}

function LeaveButton({ hire, viewer }: { hire: HireView; viewer: Viewer }) {
  const { run, pending } = useAction()
  const label = viewer === "employer" ? "Cancel this hire" : "Hand the job back"

  return (
    <ConfirmButton
      variant="ghost"
      pending={pending}
      title={`${label}?`}
      description={
        hire.escrow
          ? `You are not paid, and ${formatMoney(hire.amount)} goes back to ${hire.company}. This cannot be undone.`
          : "No money has been held yet. This cannot be undone."
      }
      confirmLabel={label}
      onConfirm={() => void run("/api/hires/leave", { hireId: hire.id }, "The job is cancelled.")}
    >
      {label}
    </ConfirmButton>
  )
}

function NextStep({ hire, viewer }: { hire: HireView; viewer: Viewer }) {
  const [reporting, setReporting] = useState(false)
  const other = viewer === "employer" ? hire.freelancerName : hire.company

  if (hire.status === "completed") {
    return hire.reviewed ? (
      <p className="text-sm text-muted-foreground">You reviewed {other}. This job is finished.</p>
    ) : (
      <ReviewForm hireId={hire.id} subject={other} />
    )
  }

  if (hire.status === "cancelled") {
    return (
      <p className="text-sm text-muted-foreground">
        {!hire.escrow
          ? "This job was cancelled before any money was held."
          : hire.escrow.disputeReason
            ? `An admin returned the money to ${hire.company}.`
            : `${hire.freelancerName} handed the job back. The money went back to ${hire.company}.`}
      </p>
    )
  }

  if (hire.escrow?.status === "DISPUTED") {
    return (
      <div className="rounded-lg bg-amber-500/10 p-3 text-sm">
        <p className="font-medium">An admin is reviewing this. The money stays held until then.</p>
        <p className="mt-1 text-muted-foreground">{hire.escrow.disputeReason}</p>
      </div>
    )
  }

  if (reporting) return <DisputeForm hireId={hire.id} onClose={() => setReporting(false)} />

  return (
    <div className="grid gap-4">
      {viewer === "freelancer" && !hire.escrow && (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm">
          The employer has not put the money in escrow yet. Wait for that before you start.
        </p>
      )}
      {viewer === "freelancer" && hire.status === "active" && <SubmitWorkForm hireId={hire.id} />}
      {viewer === "freelancer" && hire.status === "submitted" && (
        <p className="text-sm text-muted-foreground">Work sent. {hire.company} needs to accept it.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {viewer === "employer" && <EmployerMoney hire={hire} />}
        {hire.escrow && (
          <Button variant="ghost" onClick={() => setReporting(true)}>
            Report a problem
          </Button>
        )}
        {(viewer === "freelancer" || !hire.escrow) && <LeaveButton hire={hire} viewer={viewer} />}
      </div>
    </div>
  )
}

export function HireCard({ hire, viewer }: { hire: HireView; viewer: Viewer }) {
  return (
    <article className="grid content-start gap-5 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance">{hire.jobTitle}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {viewer === "employer" ? hire.freelancerName : hire.company}
          </p>
        </div>
        <div className="grid shrink-0 justify-items-end gap-1.5">
          <span className="text-lg font-semibold tabular-nums">{formatMoney(hire.amount)}</span>
          <StatusPill hire={hire} />
        </div>
      </header>

      {hire.status !== "cancelled" && <Progress hire={hire} />}

      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Agreed work</dt>
          <dd className="mt-0.5 text-pretty break-words whitespace-pre-line">{hire.scopeSummary}</dd>
        </div>
        {hire.directions && (
          <div>
            <dt className="text-muted-foreground">Directions</dt>
            <dd className="mt-0.5 text-pretty break-words">{hire.directions}</dd>
          </div>
        )}
        {hire.completionSummary && (
          <div>
            <dt className="text-muted-foreground">Work sent</dt>
            <dd className="mt-0.5 text-pretty">{hire.completionSummary}</dd>
          </div>
        )}
      </dl>

      <NextStep hire={hire} viewer={viewer} />
    </article>
  )
}
