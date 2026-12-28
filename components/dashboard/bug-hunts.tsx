"use client"

import { useState, type FormEvent } from "react"

import {
  ConfirmButton,
  EmptyState,
  Field,
  Panel,
  PanelTitle,
  Pill,
  RiskNotice,
  Select,
  SubmitButton,
} from "@/components/dashboard/primitives"
import { RatingButton } from "@/components/rating-button"
import { ReportButton } from "@/components/report-button"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { useFields } from "@/hooks/use-fields"
import {
  APPEAL_DAYS,
  REJECT_LABEL,
  REJECT_REASONS,
  SEVERITIES,
  type FindingStatus,
  type RejectReason,
  type Severity,
} from "@/lib/domain/bug-hunts"
import { formatMoney, ngwee } from "@/lib/money"
import type { BugHunt, FindingView, ListedHunt } from "@/lib/server/bug-hunt-service"

const LEVEL: Record<Severity, string> = {
  low: "Low: annoying, but nothing is lost",
  medium: "Medium: something important breaks",
  high: "High: money, accounts or private data at risk",
}

const levelOptions = SEVERITIES.map((level) => (
  <option key={level} value={level}>{LEVEL[level]}</option>
))

const STATUS: Record<FindingStatus, { label: string; tone: "neutral" | "good" | "warn" | "bad" }> = {
  waiting: { label: "Waiting for an answer", tone: "warn" },
  accepted: { label: "Paid", tone: "good" },
  rejected: { label: "Refused", tone: "bad" },
  appealed: { label: "With an admin", tone: "warn" },
  refused: { label: "Refused by an admin", tone: "bad" },
}

function Rewards({ hunt }: { hunt: Pick<BugHunt, Severity> }) {
  return (
    <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border text-sm">
      {SEVERITIES.map((level) => (
        <div key={level} className="bg-card p-3">
          <dt className="text-muted-foreground capitalize">{level}</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatMoney(hunt[level])}</dd>
        </div>
      ))}
    </dl>
  )
}

function Detail({ label, children }: { label: string; children: string | null }) {
  return children ? (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words whitespace-pre-line">{children}</dd>
    </div>
  ) : null
}

function FindingBody({ finding }: { finding: FindingView }) {
  return (
    <dl className="grid gap-3 text-sm">
      <Detail label="Steps">{finding.steps}</Detail>
      <Detail label="Should happen">{finding.expected}</Detail>
      <Detail label="Happens instead">{finding.actual}</Detail>
      <Detail label="Proof">{finding.proof}</Detail>
      <Detail label="Answer">
        {[finding.rejectReason && finding.status !== "accepted" && `${REJECT_LABEL[finding.rejectReason]}.`, finding.reply]
          .filter(Boolean)
          .join(" ") || null}
      </Detail>
    </dl>
  )
}

/** The owner answers first. An admin uses the same form when a finder asks for help. */
export function FindingCard({ finding, canDecide }: { finding: FindingView; canDecide: boolean }) {
  const { run, pending } = useAction()
  const [severity, setSeverity] = useState<Severity>(finding.severity)
  const [reason, setReason] = useState<RejectReason>("not-real")
  const [reply, setReply] = useState("")
  // The owner paid a lower level, and the finder asked an admin for more.
  const partPaid = finding.paid > 0

  const refuse = (event: FormEvent) => {
    event.preventDefault()
    void run(
      "/api/findings/decide",
      { findingId: finding.id, accept: false, reason, reply },
      partPaid ? "Settled. The finder keeps what was paid." : "Refused. The finder sees your answer.",
    )
  }

  return (
    <article className="grid content-start gap-4 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-semibold text-balance break-words">{finding.title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {finding.finderName}, for {finding.huntTitle}. {finding.paid >= finding.claimed ? "Settled as" : "They call it"} {finding.severity}.
            {finding.paid > 0 && ` ${formatMoney(finding.paid)} is ${canDecide ? "already " : ""}paid.`}
          </p>
        </div>
        <Pill tone={STATUS[finding.status].tone}>{STATUS[finding.status].label}</Pill>
      </header>
      <FindingBody finding={finding} />
      {canDecide && (
        <div className="grid gap-5 border-t pt-4">
          <p className="text-sm text-muted-foreground">Follow the steps yourself before you answer.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="How serious is it?" className="min-w-0 flex-1">
              {(id) => (
                <Select id={id} value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
                  {levelOptions}
                </Select>
              )}
            </Field>
            <ConfirmButton
              pending={pending}
              title={`Pay ${finding.finderName} for a ${severity} problem?`}
              description={
                partPaid
                  ? `${formatMoney(finding.paid)} is already paid, so only the difference comes out of the pot. This cannot be undone.`
                  : "The reward comes out of the pot. This cannot be undone."
              }
              confirmLabel="Accept and pay"
              onConfirm={() =>
                void run("/api/findings/decide", { findingId: finding.id, accept: true, severity }, partPaid ? "Settled at this level." : "Accepted and paid.")
              }
            >
              Accept and pay
            </ConfirmButton>
          </div>
          <form onSubmit={refuse} className="grid gap-3">
            <Field label={partPaid ? "Or refuse to pay more because" : "Or refuse it because"}>
              {(id) => (
                <Select id={id} value={reason} onChange={(event) => setReason(event.target.value as RejectReason)}>
                  {REJECT_REASONS.map((item) => (
                    <option key={item} value={item}>{REJECT_LABEL[item]}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Explain" hint="At least 16 characters. The finder and an admin can read it.">
              {(id) => (
                <Textarea id={id} required minLength={16} maxLength={1000} value={reply} onChange={(event) => setReply(event.target.value)} />
              )}
            </Field>
            <SubmitButton pending={pending} variant="outline" className="justify-self-start">
              {partPaid ? "Keep the lower level" : "Refuse"}
            </SubmitButton>
          </form>
        </div>
      )}
    </article>
  )
}

const EMPTY_HUNT = { title: "", scope: "", outOfScope: "", low: "", medium: "", high: "", pot: "" }

function OpenHuntForm() {
  const { run, pending } = useAction()
  const { fields, bind, reset } = useFields(EMPTY_HUNT)
  const [allowed, setAllowed] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const { title, scope, outOfScope, low, medium, high, pot } = fields
    const opened = await run(
      "/api/hunts",
      { title, scope, outOfScope, low: Number(low), medium: Number(medium), high: Number(high), pot: Number(pot), allowed },
      "Your bug hunt is open.",
    )
    if (!opened) return
    reset()
    setAllowed(false)
  }

  const money = (key: "low" | "medium" | "high" | "pot", label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <Input id={id} type="number" required min={0.01} step={0.01} max={key === "pot" ? 1_000_000 : 100_000} {...bind(key)} />}
    </Field>
  )

  return (
    <Panel className="max-w-2xl">
      <PanelTitle hint="People test your app, site or code. You pay only for problems they can prove.">
        Open a bug hunt
      </PanelTitle>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="What is being tested?" className="sm:col-span-2">
          {(id) => <Input id={id} required minLength={8} maxLength={100} placeholder="Checkout page of our shop" {...bind("title")} />}
        </Field>
        <Field label="Where to find it and what to look for" hint="At least 30 characters. Give links, test accounts and the version." className="sm:col-span-2">
          {(id) => <Textarea id={id} required minLength={30} maxLength={3000} className="min-h-28" {...bind("scope")} />}
        </Field>
        <Field label="What nobody may touch" hint="For example real customer accounts, or anything that slows the site down." className="sm:col-span-2">
          {(id) => <Textarea id={id} required minLength={4} maxLength={2000} {...bind("outOfScope")} />}
        </Field>
        {money("low", "Low problem (K)")}
        {money("medium", "Medium problem (K)")}
        {money("high", "High problem (K)")}
        {money("pot", "Whole pot (K)", "Leaves your wallet now. What is not paid out comes back when you close.")}
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" required checked={allowed} onChange={(event) => setAllowed(event.target.checked)} className="mt-0.5 size-4 accent-primary" />
          I own this, or I am allowed to let others test it.
        </label>
        <SubmitButton pending={pending} className="sm:justify-self-start">Open and fill the pot</SubmitButton>
      </form>
    </Panel>
  )
}

export function OwnerHunts({ hunts, findings }: { hunts: ListedHunt[]; findings: FindingView[] }) {
  const { run, pending } = useAction()
  const ordered = [...findings].sort((a, b) => Number(b.status === "waiting") - Number(a.status === "waiting"))

  return (
    <div className="grid gap-6">
      {hunts.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card">
          {hunts.map((hunt) => (
            <li key={hunt.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-medium text-balance break-words">{hunt.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                  {hunt.status === "open"
                    ? `${formatMoney(hunt.pot)} in the pot, ${formatMoney(hunt.free)} free for new reports`
                    : hunt.status === "removed" ? "Taken down by an admin" : "Closed"}
                  {hunt.status !== "open" && hunt.pot > hunt.free && `, ${formatMoney(ngwee(hunt.pot - hunt.free))} is set aside for reports that are not settled`}
                </p>
              </div>
              {hunt.status === "open" && (
                <ConfirmButton
                  variant="outline"
                  size="sm"
                  pending={pending}
                  title={`Close ${hunt.title}?`}
                  description={`No new reports can come in, and ${formatMoney(hunt.free)} goes back to your wallet.${hunt.pot > hunt.free ? ` ${formatMoney(ngwee(hunt.pot - hunt.free))} stays set aside until the last reports are settled. Come back then to take back what is left.` : ""}`}
                  confirmLabel="Close it"
                  onConfirm={() => void run("/api/hunts/close", { huntId: hunt.id }, "Closed. No new reports can come in.")}
                >
                  Close
                </ConfirmButton>
              )}
              {hunt.status !== "open" && hunt.free > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => void run("/api/hunts/close", { huntId: hunt.id }, "The money is back in your wallet.")}
                >
                  Take back {formatMoney(hunt.free)}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {ordered.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Reports</h2>
          <div className="grid gap-4 xl:grid-cols-2">
            {ordered.map((finding) => (
              <FindingCard key={finding.id} finding={finding} canDecide={finding.status === "waiting"} />
            ))}
          </div>
        </section>
      )}
      <OpenHuntForm />
    </div>
  )
}

const EMPTY_FINDING = { title: "", steps: "", expected: "", actual: "", proof: "" }

function ReportProblemDialog({ hunt }: { hunt: ListedHunt }) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  const [severity, setSeverity] = useState<Severity>("low")
  const { fields, bind, reset } = useFields(EMPTY_FINDING)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const sent = await run(
      "/api/findings",
      { ...fields, huntId: hunt.id, severity },
      `Sent. ${formatMoney(hunt[severity])} is set aside until ${hunt.company} answers.`,
    )
    if (!sent) return
    reset()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={hunt.free < hunt.low}>{hunt.free < hunt.low ? "Pot is promised" : "Send a report"}</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Report a problem in {hunt.title}</DialogTitle>
          <DialogDescription>
            Only send what you have seen happen. Two reports that turn out not to be real end your part in this hunt.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="The problem in one line">
            {(id) => <Input id={id} required minLength={8} maxLength={120} {...bind("title")} />}
          </Field>
          <Field label="How serious is it?">
            {(id) => (
              <Select id={id} value={severity} onChange={(event) => setSeverity(event.target.value as Severity)}>
                {levelOptions}
              </Select>
            )}
          </Field>
          <Field label="Every step to make it happen" hint="At least 40 characters. The owner follows these exactly.">
            {(id) => <Textarea id={id} required minLength={40} maxLength={5000} className="min-h-28" {...bind("steps")} />}
          </Field>
          <Field label="What should happen">
            {(id) => <Textarea id={id} required minLength={10} maxLength={1000} {...bind("expected")} />}
          </Field>
          <Field label="What happens instead">
            {(id) => <Textarea id={id} required minLength={10} maxLength={1000} {...bind("actual")} />}
          </Field>
          <Field label="Proof" hint="At least 20 characters. Paste real output, or a link to a recording.">
            {(id) => <Textarea id={id} required minLength={20} maxLength={5000} {...bind("proof")} />}
          </Field>
          <SubmitButton pending={pending}>Send report</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function FinderHunts({ hunts, findings }: { hunts: ListedHunt[]; findings: FindingView[] }) {
  const { run, pending } = useAction()

  return (
    <div className="grid gap-6">
      {hunts.length === 0 ? (
        <EmptyState title="No bug hunts right now">When someone pays for problems in their app or site, it shows up here.</EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {hunts.map((hunt) => (
            <article key={hunt.id} className="grid content-start gap-4 rounded-xl border bg-card p-5">
              <header>
                <h3 className="font-semibold text-balance break-words">{hunt.title}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                  {hunt.company}, {formatMoney(hunt.pot)} held in the pot
                </p>
                <RatingButton userId={hunt.ownerId} name={hunt.company} rating={hunt.customerRating} />
              </header>
              <RiskNotice check={hunt.scamCheck} />
              <Rewards hunt={hunt} />
              <dl className="grid gap-3 text-sm">
                <Detail label="What to test">{hunt.scope}</Detail>
                <Detail label="Do not touch">{hunt.outOfScope}</Detail>
              </dl>
              <footer className="flex flex-wrap items-center justify-end gap-1 border-t pt-4">
                <ReportButton kind="hunt" id={hunt.id} what="this bug hunt" />
                <ReportProblemDialog hunt={hunt} />
              </footer>
            </article>
          ))}
        </div>
      )}
      {findings.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Your reports</h2>
          <div className="grid gap-4 xl:grid-cols-2">
            {findings.map((finding) => (
              <article key={finding.id} className="grid content-start gap-4 rounded-xl border bg-card p-5">
                <header className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-balance break-words">{finding.title}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                      {finding.huntTitle}
                      {finding.paid > 0 && `, you earned ${formatMoney(finding.paid)}`}
                    </p>
                  </div>
                  <Pill tone={STATUS[finding.status].tone}>{STATUS[finding.status].label}</Pill>
                </header>
                <FindingBody finding={finding} />
                {finding.canAskAdmin && (
                  <div className="border-t pt-4">
                    <ConfirmButton
                      variant="outline"
                      pending={pending}
                      title="Ask an admin to decide?"
                      description="An admin follows your steps and decides if you are paid. Their answer is final."
                      confirmLabel="Ask an admin"
                      onConfirm={() => void run("/api/findings/ask-admin", { findingId: finding.id }, "An admin will look at it.")}
                    >
                      Ask an admin
                    </ConfirmButton>
                    {finding.status !== "waiting" && (
                      <p className="mt-2 text-xs text-muted-foreground">You can ask within {APPEAL_DAYS} days of the answer.</p>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
