"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Area, AreaChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { DashboardPage } from "@/components/dashboard/dashboard-page"
import {
  chartAxis,
  chartTooltip,
  ConfirmButton,
  EmptyState,
  Field,
  Panel,
  PanelTitle,
  Pill,
  type AttentionItem,
} from "@/components/dashboard/primitives"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { formatMoney } from "@/lib/money"
import type { AdminDashboardSnapshot } from "@/lib/server/dashboard-service"
import type { SessionUser } from "@/lib/types"

type Dispute = AdminDashboardSnapshot["disputes"][number]

const MIN_NOTE = 12

function DisputeCard({ dispute }: { dispute: Dispute }) {
  const { run, pending } = useAction()
  const [resolution, setResolution] = useState("")
  const amount = formatMoney(dispute.amount)
  const ready = resolution.trim().length >= MIN_NOTE

  const settle = (action: "release" | "refund", success: string) =>
    void run("/api/disputes/resolve", { disputeId: dispute.id, action, resolution }, success)

  return (
    <article className="grid content-start gap-4 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-balance">{dispute.jobTitle}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {dispute.company} and {dispute.freelancerName}. Raised by {dispute.openedByName}.
          </p>
        </div>
        <div className="grid shrink-0 justify-items-end gap-1.5">
          <span className="text-lg font-semibold tabular-nums">{amount}</span>
          <Pill tone={dispute.status === "RESOLVED" ? "good" : "warn"}>
            {dispute.status === "RESOLVED" ? "Settled" : "Needs a decision"}
          </Pill>
        </div>
      </header>

      <dl className="grid gap-3 text-sm">
        {(
          [
            ["Complaint", dispute.reason],
            ["Agreed work", dispute.scopeSummary],
            ["Work sent", dispute.completionSummary ?? "Nothing was sent."],
            ["Decision", dispute.resolution],
          ] as const
        ).map(
          ([label, text]) =>
            text && (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-pretty">{text}</dd>
              </div>
            ),
        )}
      </dl>

      {dispute.status !== "RESOLVED" && (
        <div className="grid gap-3 border-t pt-4">
          <Field label="Why are you deciding this way?" hint={`At least ${MIN_NOTE} characters. It is kept on record.`}>
            {(id) => (
              <Textarea
                id={id}
                maxLength={2000}
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <ConfirmButton
              variant="outline"
              disabled={!ready}
              pending={pending}
              title={`Pay ${dispute.freelancerName} ${amount}?`}
              description={`${dispute.company} does not get this money back. This cannot be undone.`}
              confirmLabel={`Pay ${amount}`}
              onConfirm={() => settle("release", `${amount} paid to ${dispute.freelancerName}.`)}
            >
              Pay {dispute.freelancerName}
            </ConfirmButton>
            <ConfirmButton
              variant="outline"
              disabled={!ready}
              pending={pending}
              title={`Return ${amount} to ${dispute.company}?`}
              description={`${dispute.freelancerName} is not paid and gets a report on their record. This cannot be undone.`}
              confirmLabel={`Return ${amount}`}
              onConfirm={() => settle("refund", `${amount} returned to ${dispute.company}.`)}
            >
              Refund {dispute.company}
            </ConfirmButton>
          </div>
        </div>
      )}
    </article>
  )
}

const SEVERITY_TONE = { low: "neutral", medium: "warn", high: "bad", critical: "bad" } as const

function ResetPanel() {
  const router = useRouter()
  const { run, pending } = useAction()

  return (
    <Panel>
      <PanelTitle hint="Puts every account, job and payment back to the starting demo data and signs everyone out.">
        Reset demo data
      </PanelTitle>
      <ConfirmButton
        variant="outline"
        pending={pending}
        title="Reset all demo data?"
        description="Every job, hire, payment and review made since the last reset is deleted. This cannot be undone."
        confirmLabel="Reset everything"
        onConfirm={() =>
          void run("/api/auth/reset", {}, "Demo data is reset.").then((done) => done && router.push("/auth"))
        }
      >
        Reset demo data
      </ConfirmButton>
    </Panel>
  )
}

export function AdminDashboardView({
  data,
  session,
}: {
  data: AdminDashboardSnapshot
  session: SessionUser
}) {
  const open = data.disputes.filter((dispute) => dispute.status !== "RESOLVED")
  const settled = data.disputes.filter((dispute) => dispute.status === "RESOLVED")
  const attention: AttentionItem[] = open.map((dispute) => ({
    id: dispute.id,
    tab: "disputes",
    text: `Decide who gets ${formatMoney(dispute.amount)} for ${dispute.jobTitle}`,
  }))

  return (
    <DashboardPage
      session={session}
      title="Marketplace safety"
      summary={`${open.length} open ${open.length === 1 ? "dispute" : "disputes"}, ${data.recentFlags.length} flagged ${data.recentFlags.length === 1 ? "account" : "accounts or posts"}`}
      attention={attention}
      nothingWaiting="No disputes are waiting for a decision."
      stats={data.stats}
      tabs={[
        {
          id: "disputes",
          label: "Disputes",
          count: open.length,
          content: () =>
            data.disputes.length === 0 ? (
              <EmptyState title="No disputes">Problems reported by either side show up here.</EmptyState>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {[...open, ...settled].map((dispute) => (
                  <DisputeCard key={dispute.id} dispute={dispute} />
                ))}
              </div>
            ),
        },
        {
          id: "flags",
          label: "Flags",
          count: data.recentFlags.length,
          content: () => (
            <ul className="divide-y rounded-xl border bg-card">
              {data.recentFlags.map((flag) => (
                <li key={flag.id} className="flex items-start justify-between gap-6 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {flag.account} <span className="font-normal text-muted-foreground">{flag.type}</span>
                    </p>
                    <p className="mt-1 text-sm text-pretty break-words">{flag.reason}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{flag.detectedAt}</p>
                  </div>
                  <Pill tone={SEVERITY_TONE[flag.severity]}>{flag.severity}</Pill>
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: "trends",
          label: "Trends",
          content: () => (
            <div className="grid gap-4">
              <p className="rounded-lg bg-amber-500/10 p-3 text-sm">
                These charts use sample numbers to show the layout. They are not real activity.
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel>
                  <PanelTitle hint="Sample data">Average trust</PanelTitle>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={data.platformTrustTrend} margin={{ left: -24, right: 8 }}>
                      <XAxis dataKey="month" {...chartAxis} />
                      <YAxis domain={[0, 100]} {...chartAxis} />
                      <Tooltip {...chartTooltip} />
                      <Area dataKey="index" name="Trust" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.12} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Panel>
                <Panel>
                  <PanelTitle hint="Sample data">People on the marketplace</PanelTitle>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={data.growthData} margin={{ left: -8, right: 8 }}>
                      <XAxis dataKey="month" {...chartAxis} />
                      <YAxis {...chartAxis} />
                      <Tooltip {...chartTooltip} />
                      <Line type="monotone" dataKey="freelancers" name="Workers" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="employers" name="Employers" stroke="var(--chart-4)" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                  <p className="mt-2 flex gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-chart-1" />Workers</span>
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-chart-4" />Employers</span>
                  </p>
                </Panel>
              </div>
            </div>
          ),
        },
        { id: "demo", label: "Demo", content: () => <ResetPanel /> },
      ]}
    />
  )
}
