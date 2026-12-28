"use client"

import { useState } from "react"

import { ConfirmButton, EmptyState, Field, Pill } from "@/components/dashboard/primitives"
import { Input } from "@/components/ui/input"
import { useAction } from "@/hooks/use-action"
import type { AdminDashboardSnapshot } from "@/lib/server/dashboard-service"

const SEVERITY_TONE = { low: "neutral", medium: "warn", high: "bad", critical: "bad" } as const
const MIN_REASON = 8

/** Every admin action needs a reason, which goes on the record. */
function useReason() {
  const { run, pending } = useAction()
  const [reason, setReason] = useState("")

  return {
    pending,
    disabled: reason.trim().length < MIN_REASON,
    act: (body: object, success: string) => void run("/api/admin/moderate", { ...body, reason }, success),
    field: (
      <Field label="Reason" hint={`At least ${MIN_REASON} characters. It is kept on record.`}>
        {(id) => <Input id={id} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />}
      </Field>
    ),
  }
}

function FlagItem({ flag }: { flag: AdminDashboardSnapshot["recentFlags"][number] }) {
  const { act, field, ...button } = useReason()

  return (
    <li className="grid gap-4 px-5 py-4">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-medium">
            {flag.account} <span className="font-normal text-muted-foreground">{flag.type}</span>
          </p>
          <p className="mt-1 text-sm text-pretty break-words">{flag.reason}</p>
          <p className="mt-1 text-xs text-muted-foreground">{flag.detectedAt}</p>
        </div>
        <Pill tone={SEVERITY_TONE[flag.severity]}>{flag.severity}</Pill>
      </div>
      <details>
        <summary className="cursor-pointer rounded text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Decide
        </summary>
        <div className="mt-3 grid gap-3">
          {field}
          <div className="flex flex-wrap gap-2">
            <ConfirmButton
              variant="outline"
              size="sm"
              {...button}
              title="Dismiss this flag?"
              description="Nothing happens to the post or the account."
              confirmLabel="Dismiss"
              onConfirm={() => act({ action: "dismiss-flag", id: flag.id }, "Flag dismissed.")}
            >
              Dismiss
            </ConfirmButton>
            {flag.target && (
              <ConfirmButton
                variant="outline"
                size="sm"
                {...button}
                title="Take this post down?"
                description="Nobody can see or use it any more. This cannot be undone."
                confirmLabel="Take it down"
                onConfirm={() => act({ action: "take-down", ...flag.target }, "The post is taken down.")}
              >
                Take the post down
              </ConfirmButton>
            )}
            {flag.canSuspend && (
              <ConfirmButton
                variant="outline"
                size="sm"
                {...button}
                title={`Suspend ${flag.account}?`}
                description="They are signed out and cannot sign in. Their open jobs are closed. Money already held stays held."
                confirmLabel="Suspend"
                onConfirm={() => act({ action: "suspend", id: flag.accountId }, `${flag.account} is suspended.`)}
              >
                Suspend the account
              </ConfirmButton>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

function SuspendedItem({ account }: { account: AdminDashboardSnapshot["suspended"][number] }) {
  const { act, field, ...button } = useReason()

  return (
    <li className="grid gap-3 px-5 py-4">
      <p>
        <span className="font-medium">{account.name}</span>{" "}
        <span className="text-sm text-muted-foreground">{account.reason}</span>
      </p>
      {field}
      <ConfirmButton
        variant="outline"
        size="sm"
        className="justify-self-start"
        {...button}
        title={`Let ${account.name} back in?`}
        description="They can sign in again. Jobs that were closed stay closed."
        confirmLabel="Let them back in"
        onConfirm={() => act({ action: "restore", id: account.id }, `${account.name} can sign in again.`)}
      >
        Let them back in
      </ConfirmButton>
    </li>
  )
}

export function FlagsPanel({
  flags,
  suspended,
  actions,
}: {
  flags: AdminDashboardSnapshot["recentFlags"]
  suspended: AdminDashboardSnapshot["suspended"]
  actions: AdminDashboardSnapshot["actions"]
}) {
  return (
    <div className="grid gap-8">
      {flags.length === 0 ? (
        <EmptyState title="Nothing is flagged">Risky wording and reports from members show up here.</EmptyState>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {flags.map((flag) => <FlagItem key={flag.id} flag={flag} />)}
        </ul>
      )}
      {suspended.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Suspended accounts</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {suspended.map((account) => <SuspendedItem key={account.id} account={account} />)}
          </ul>
        </section>
      )}
      {actions.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">What admins did</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {actions.map((action) => (
              <li key={action.id} className="px-5 py-3">
                <p><span className="font-medium">{action.action}:</span> {action.target}</p>
                <p className="mt-0.5 text-muted-foreground">{action.at}, {action.admin}. {action.reason}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
