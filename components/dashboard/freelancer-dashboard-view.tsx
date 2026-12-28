"use client"

import { useState, type FormEvent } from "react"
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { AccountPanel, recoveryReminder } from "@/components/dashboard/account-panel"
import { FinderHunts } from "@/components/dashboard/bug-hunts"
import { DashboardPage } from "@/components/dashboard/dashboard-page"
import { HireCard } from "@/components/dashboard/hire-card"
import { WorkerQuickTasks } from "@/components/dashboard/quick-tasks"
import {
  chartAxis,
  chartTooltip,
  EmptyState,
  Field,
  Panel,
  PanelTitle,
  Pill,
  ReviewList,
  RiskNotice,
  SubmitButton,
  type AttentionItem,
} from "@/components/dashboard/primitives"
import { WorkerServices } from "@/components/dashboard/services"
import { RatingButton } from "@/components/rating-button"
import { ReportButton } from "@/components/report-button"
import { TrustMeter } from "@/components/trust-meter"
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
import { formatMoney, toKwacha } from "@/lib/money"
import type { FreelancerDashboardSnapshot } from "@/lib/server/dashboard-service"
import type { SessionUser } from "@/lib/types"

type Job = FreelancerDashboardSnapshot["jobRecommendations"][number]

const WORK_MODE: Record<string, string> = { onsite: "On site", hybrid: "Part on site", remote: "Remote" }

function ApplyDialog({ job }: { job: Job }) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  const [coverLetter, setCoverLetter] = useState("")
  const [rate, setRate] = useState(String(toKwacha(job.budgetMin)))
  const [days, setDays] = useState("7")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const sent = await run(
      "/api/applications",
      { jobId: job.id, coverLetter, proposedRate: Number(rate), estimatedDays: Number(days) },
      `Application sent to ${job.company}.`,
    )
    if (sent) setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={job.scamCheck.level === "low" ? "default" : "outline"}>Apply</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{job.title}</DialogTitle>
          <DialogDescription>
            {job.company} pays {job.budget}.
          </DialogDescription>
        </DialogHeader>
        <RiskNotice check={job.scamCheck} />
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Why are you a good fit?" hint="At least 20 characters." className="sm:col-span-2">
            {(id) => (
              <Textarea
                id={id}
                required
                minLength={20}
                maxLength={2000}
                className="min-h-28"
                value={coverLetter}
                onChange={(event) => setCoverLetter(event.target.value)}
              />
            )}
          </Field>
          <Field label="Your price (K)">
            {(id) => (
              <Input
                id={id}
                type="number"
                required
                min={0.01}
                step={0.01}
                max={1_000_000}
                value={rate}
                onChange={(event) => setRate(event.target.value)}
              />
            )}
          </Field>
          <Field label="Days needed">
            {(id) => (
              <Input
                id={id}
                type="number"
                required
                min={1}
                max={365}
                value={days}
                onChange={(event) => setDays(event.target.value)}
              />
            )}
          </Field>
          <SubmitButton pending={pending} className="sm:col-span-2">
            Send application
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function JobCard({ job }: { job: Job }) {
  return (
    <article className="grid content-start gap-4 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-balance">{job.title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {job.company}, {(WORK_MODE[job.workMode] ?? job.workMode).toLowerCase()}, {job.posted}
          </p>
          <RatingButton userId={job.customerId} name={job.company} rating={job.customerRating} />
        </div>
        <Pill>{job.match}% match</Pill>
      </header>
      <RiskNotice check={job.scamCheck} />
      <p className="text-pretty">{job.description}</p>
      {job.reasons.length > 0 && <p className="text-sm text-muted-foreground">{job.reasons.join(". ")}.</p>}
      <footer className="flex items-center justify-between gap-4 border-t pt-4">
        <span className="font-semibold tabular-nums">{job.budget}</span>
        <div className="flex items-center gap-1">
          <ReportButton kind="job" id={job.id} what="this job" />
          <ApplyDialog job={job} />
        </div>
      </footer>
    </article>
  )
}

function attention(data: FreelancerDashboardSnapshot): AttentionItem[] {
  const offers = data.nearbyTasks
    .filter((task) => task.offeredToYou && task.scamCheck.level === "low")
    .map((task) => ({
      id: task.id,
      tab: "quick",
      text: `${task.company} offered you ${formatMoney(task.price)} for ${task.title}`,
    }))
  const hires = data.hires.flatMap((hire): AttentionItem[] => {
    if (hire.status === "active" && hire.escrow?.status === "LOCKED") {
      return [{ id: hire.id, tab: "hires", text: `${formatMoney(hire.amount)} is held for ${hire.jobTitle}. Send your work when it is done` }]
    }
    if (hire.status === "completed" && !hire.reviewed) {
      return [{ id: hire.id, tab: "hires", text: `Review ${hire.company} for ${hire.jobTitle}` }]
    }
    return []
  })

  const setup = data.workSettings
    ? []
    : [{ id: "setup", tab: "quick", text: "Say where you work and what you do, so tasks near you can find you" }]

  return [...offers, ...hires, ...setup, ...recoveryReminder(data.account)]
}

export function FreelancerDashboardView({
  data,
  session,
}: {
  data: FreelancerDashboardSnapshot
  session: SessionUser
}) {
  return (
    <DashboardPage
      session={session}
      title={data.profile.name}
      summary={
        <>
          <strong className="font-semibold text-foreground">{data.profile.walletBalance}</strong> in your wallet,{" "}
          <strong className="font-semibold text-foreground">{data.profile.protectedPipeline}</strong> held for you in escrow
        </>
      }
      attention={attention(data)}
      nothingWaiting="Nothing is waiting for you. Here is work that fits your skills."
      stats={data.stats}
      tabs={[
        {
          id: "quick",
          label: "Quick tasks",
          count: data.nearbyTasks.length,
          content: (open) => (
            <WorkerQuickTasks
              tasks={data.nearbyTasks}
              settings={data.workSettings}
              onAccepted={() => open("hires")}
            />
          ),
        },
        {
          id: "find",
          label: "Find work",
          count: data.jobRecommendations.length,
          content: () =>
            data.jobRecommendations.length === 0 ? (
              <EmptyState title="No new jobs right now">You have applied to every open job that fits you.</EmptyState>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {data.jobRecommendations.map((job) => (
                  <JobCard key={job.id} job={job} />
                ))}
              </div>
            ),
        },
        {
          id: "hunts",
          label: "Bug hunts",
          count: data.hunts.length,
          content: () => <FinderHunts hunts={data.hunts} findings={data.findings} />,
        },
        {
          id: "services",
          label: "Your services",
          count: data.offers.length,
          content: () => <WorkerServices offers={data.offers} />,
        },
        {
          id: "hires",
          label: "Your work",
          count: data.hires.length,
          content: () =>
            data.hires.length === 0 ? (
              <EmptyState title="No jobs yet">When an employer hires you, the job and its payment show up here.</EmptyState>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {data.hires.map((hire) => (
                  <HireCard key={hire.id} hire={hire} viewer="freelancer" />
                ))}
              </div>
            ),
        },
        {
          id: "applications",
          label: "Applications",
          count: data.applications.length,
          content: () =>
            data.applications.length === 0 ? (
              <EmptyState title="No applications yet">Apply to a job and follow it here.</EmptyState>
            ) : (
              <ul className="divide-y rounded-xl border bg-card">
                {data.applications.map((application) => (
                  <li key={application.id} className="flex items-center justify-between gap-6 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-medium text-balance">{application.jobTitle}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                        {application.company}, you asked for {formatMoney(application.proposedRate)}
                      </p>
                    </div>
                    <Pill tone={application.status === "hired" ? "good" : "neutral"}>{application.status}</Pill>
                  </li>
                ))}
              </ul>
            ),
        },
        {
          id: "trust",
          label: "Trust and reviews",
          count: data.reviews.length,
          content: () => (
            <div className="grid gap-6">
              <Panel className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
                {data.trustReasons && <TrustMeter score={data.trustScore} size="md" />}
                <div className="grid gap-3 text-sm">
                  <h2 className="text-base font-semibold">
                    {data.trustReasons ? `Why your score is ${data.trustScore}` : "You are new here"}
                  </h2>
                  {!data.trustReasons && <p>Customers see "New here" until your first job is finished. Then you get a score.</p>}
                  <ul className="grid gap-1.5">
                    {data.trustReasons?.drivers.map((reason) => (
                      <li key={reason}><Pill tone="good">Helps</Pill> <span className="ml-1.5">{reason}</span></li>
                    ))}
                    {data.trustReasons?.cautions.map((reason) => (
                      <li key={reason}><Pill tone="warn">Hurts</Pill> <span className="ml-1.5">{reason}</span></li>
                    ))}
                  </ul>
                  <p className="text-muted-foreground">Finish jobs, earn good reviews and help others on the forum to raise it.</p>
                </div>
              </Panel>
              <ReviewList reviews={data.reviews} empty="Employers can review you after a job is finished and paid." />
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel>
                  <PanelTitle>Trust score</PanelTitle>
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={data.trustHistory} margin={{ left: -24, right: 8 }}>
                      <XAxis dataKey="month" {...chartAxis} />
                      <YAxis domain={[0, 100]} {...chartAxis} />
                      <Tooltip {...chartTooltip} />
                      <Area dataKey="score" name="Score" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.12} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </Panel>
                <Panel>
                  <PanelTitle>Earnings (K)</PanelTitle>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={data.earningsData} margin={{ left: -8, right: 8 }}>
                      <XAxis dataKey="month" {...chartAxis} />
                      <YAxis {...chartAxis} />
                      <Tooltip {...chartTooltip} />
                      <Bar dataKey="amount" name="Earned" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Panel>
              </div>
            </div>
          ),
        },
        { id: "account", label: "Account", content: () => <AccountPanel account={data.account} role={session.role} /> },
      ]}
    />
  )
}
