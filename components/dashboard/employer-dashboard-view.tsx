"use client"

import { useState, type FormEvent } from "react"
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { AccountPanel, recoveryReminder } from "@/components/dashboard/account-panel"
import { OwnerHunts } from "@/components/dashboard/bug-hunts"
import { DashboardPage } from "@/components/dashboard/dashboard-page"
import { HireCard } from "@/components/dashboard/hire-card"
import { EmployerQuickTasks } from "@/components/dashboard/quick-tasks"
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
  RiskyPostNotice,
  Select,
  SubmitButton,
  TrustPill,
  type AttentionItem,
} from "@/components/dashboard/primitives"
import { RatingButton } from "@/components/rating-button"
import { BrowseServices } from "@/components/dashboard/services"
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
import type { EmployerDashboardSnapshot } from "@/lib/server/dashboard-service"
import type { SessionUser } from "@/lib/types"

type Application = EmployerDashboardSnapshot["applications"][number]

/** Applicants the employer can still hire. A filled job has no one waiting. */
function waitingApplicants({ applications, jobs }: EmployerDashboardSnapshot) {
  const openJobs = new Set(jobs.filter((job) => job.status === "open").map((job) => job.id))

  return applications.filter(
    ({ jobId, status }) => openJobs.has(jobId) && (status === "applied" || status === "shortlisted"),
  )
}

function HireDialog({ application }: { application: Application }) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(
    // An hourly or daily rate is not the total, so the employer has to work that out.
    application.rateType === "fixed" ? String(toKwacha(application.proposedRate)) : "",
  )
  const [scopeSummary, setScope] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const hired = await run(
      "/api/hires",
      { applicationId: application.id, agreedAmount: Number(amount), scopeSummary },
      `${application.freelancerName} is hired. Fund the escrow so they can start.`,
    )
    if (hired) setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Hire</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hire {application.freelancerName}</DialogTitle>
          <DialogDescription>
            For {application.jobTitle}. No money moves until you fund the escrow.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field label="Total to pay (K)" hint={`They asked for ${formatMoney(application.proposedRate)} ${application.rateType}, for ${application.estimatedDays} days.`}>
            {(id) => (
              <Input
                id={id}
                type="number"
                required
                min={0.01}
                step={0.01}
                max={1_000_000}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            )}
          </Field>
          <Field label="What will they deliver?" hint="At least 16 characters. This is what an admin checks if there is a dispute.">
            {(id) => (
              <Textarea
                id={id}
                required
                minLength={16}
                maxLength={1000}
                value={scopeSummary}
                onChange={(event) => setScope(event.target.value)}
              />
            )}
          </Field>
          <SubmitButton pending={pending}>Hire {application.freelancerName}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ApplicationCard({ application, rating }: { application: Application; rating: number }) {
  return (
    <article className="grid content-start gap-4 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold">{application.freelancerName}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{application.freelancerHeadline}</p>
          <RatingButton userId={application.freelancerId} name={application.freelancerName} rating={rating} />
        </div>
        <TrustPill score={application.freelancerTrustScore} jobsDone={application.freelancerJobsDone} />
      </header>
      <RiskNotice check={application.scamCheck} />
      <p className="text-pretty">{application.coverLetter}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        For {application.jobTitle}. {application.fitScore}% match, {application.estimatedDays} days.
      </p>
      <footer className="flex items-center justify-between gap-4 border-t pt-4">
        <span className="font-semibold tabular-nums">
          {formatMoney(application.proposedRate)}{" "}
          <span className="text-sm font-normal text-muted-foreground">{application.rateType}</span>
        </span>
        <HireDialog application={application} />
      </footer>
    </article>
  )
}

const EMPTY_JOB = {
  title: "",
  category: "digital",
  tags: "",
  location: "Lusaka",
  workMode: "onsite",
  rateType: "fixed",
  budgetMin: "",
  budgetMax: "",
  description: "",
  shiftHours: "",
  requiresTransport: false,
  requiresEquipment: false,
  certifications: "",
  tools: "",
  experienceLevel: "mid",
}

const splitList = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean)

function PostJobForm({ onPosted }: { onPosted: () => void }) {
  const { run, pending } = useAction()
  const [job, setJob] = useState(EMPTY_JOB)
  const [flagged, setFlagged] = useState(false)

  const bind = (key: Exclude<keyof typeof EMPTY_JOB, "requiresTransport" | "requiresEquipment">) => ({
    value: job[key],
    onChange: (event: { target: { value: string } }) =>
      setJob((current) => ({ ...current, [key]: event.target.value })),
  })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await run<{ flagged: boolean }>(
      "/api/jobs",
      {
        ...job,
        currency: "ZMW",
        budgetMin: Number(job.budgetMin),
        budgetMax: Number(job.budgetMax),
        shiftHours: job.shiftHours ? Number(job.shiftHours) : null,
        tags: splitList(job.tags),
        certifications: splitList(job.certifications),
        tools: splitList(job.tools),
      },
      "Your job is posted.",
    )
    if (!result) return
    setJob(EMPTY_JOB)
    setFlagged(result.flagged)
    if (!result.flagged) onPosted()
  }

  return (
    <Panel className="mx-auto max-w-2xl">
      <PanelTitle hint="Say what the work is, where it is, and what done looks like.">Post a job</PanelTitle>
      {flagged && <RiskyPostNotice what="job" />}
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title" className="sm:col-span-2">
          {(id) => <Input id={id} required minLength={8} maxLength={120} placeholder="Electrician for a night shift" {...bind("title")} />}
        </Field>
        <Field label="Description" hint="At least 24 characters." className="sm:col-span-2">
          {(id) => <Textarea id={id} required minLength={24} maxLength={3000} className="min-h-28" {...bind("description")} />}
        </Field>
        <Field label="Type of work">
          {(id) => (
            <Select id={id} {...bind("category")}>
              <option value="trade">Trade</option>
              <option value="field">Field</option>
              <option value="operations">Operations</option>
              <option value="digital">Digital</option>
            </Select>
          )}
        </Field>
        <Field label="Skills" hint="Separate with commas.">
          {(id) => <Input id={id} required placeholder="Wiring, Fault finding" {...bind("tags")} />}
        </Field>
        <Field label="Location">{(id) => <Input id={id} required minLength={2} maxLength={80} {...bind("location")} />}</Field>
        <Field label="Where they work">
          {(id) => (
            <Select id={id} {...bind("workMode")}>
              <option value="onsite">On site</option>
              <option value="hybrid">Part on site</option>
              <option value="remote">Remote</option>
            </Select>
          )}
        </Field>
        <Field label="Lowest pay (K)">
          {(id) => <Input id={id} type="number" required min={0.01} step={0.01} max={1_000_000} {...bind("budgetMin")} />}
        </Field>
        <Field label="Highest pay (K)">
          {(id) => (
            <Input id={id} type="number" required min={job.budgetMin || 0.01} step="any" max={1_000_000} {...bind("budgetMax")} />
          )}
        </Field>
        <Field label="Pay is">
          {(id) => (
            <Select id={id} {...bind("rateType")}>
              <option value="fixed">For the whole job</option>
              <option value="hourly">Per hour</option>
              <option value="daily">Per day</option>
              <option value="weekly">Per week</option>
            </Select>
          )}
        </Field>
        <Field label="Experience">
          {(id) => (
            <Select id={id} {...bind("experienceLevel")}>
              <option value="entry">Entry</option>
              <option value="mid">Some experience</option>
              <option value="senior">Senior</option>
            </Select>
          )}
        </Field>
        <details className="sm:col-span-2">
          <summary className="cursor-pointer rounded text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Shift, tools and certificates (optional)
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Certificates">{(id) => <Input id={id} {...bind("certifications")} />}</Field>
            <Field label="Tools">{(id) => <Input id={id} {...bind("tools")} />}</Field>
            <Field label="Shift length (hours)">
              {(id) => <Input id={id} type="number" min={0.5} max={24} step={0.5} {...bind("shiftHours")} />}
            </Field>
            <div className="grid content-end gap-2 text-sm">
              {(
                [
                  ["requiresTransport", "They need their own transport"],
                  ["requiresEquipment", "They need their own equipment"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={job[key]}
                    onChange={(event) => setJob((current) => ({ ...current, [key]: event.target.checked }))}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </details>
        <SubmitButton pending={pending} className="sm:col-span-2 sm:justify-self-start">
          Post job
        </SubmitButton>
      </form>
    </Panel>
  )
}

function attention(data: EmployerDashboardSnapshot): AttentionItem[] {
  const hires = data.hires.flatMap((hire): AttentionItem[] => {
    const open = hire.status === "active" || hire.status === "submitted"

    if (open && !hire.escrow) {
      return [{ id: hire.id, tab: "hires", text: `Fund ${formatMoney(hire.amount)} so ${hire.freelancerName} can start` }]
    }
    if (hire.status === "submitted" && hire.escrow?.status === "LOCKED") {
      return [{ id: hire.id, tab: "hires", text: `Check the work from ${hire.freelancerName} and pay ${formatMoney(hire.amount)}` }]
    }
    if (hire.status === "completed" && !hire.reviewed) {
      return [{ id: hire.id, tab: "hires", text: `Review ${hire.freelancerName} for ${hire.jobTitle}` }]
    }
    return []
  })
  const reports = data.findings
    .filter((finding) => finding.status === "waiting")
    .map((finding) => ({ id: finding.id, tab: "hunts", text: `Check the report from ${finding.finderName}: ${finding.title}` }))
  const leftovers = data.hunts
    .filter((hunt) => hunt.status !== "open" && hunt.free > 0)
    .map((hunt) => ({ id: hunt.id, tab: "hunts", text: `Take back ${formatMoney(hunt.free)} left in ${hunt.title}` }))
  const waiting = waitingApplicants(data).length

  return waiting
    ? [...hires, ...reports, ...leftovers, { id: "applications", tab: "applicants", text: `${waiting} ${waiting === 1 ? "applicant is" : "applicants are"} waiting for an answer` }, ...recoveryReminder(data.account)]
    : [...hires, ...reports, ...leftovers, ...recoveryReminder(data.account)]
}

export function EmployerDashboardView({
  data,
  session,
}: {
  data: EmployerDashboardSnapshot
  session: SessionUser
}) {
  const ratings = new Map(data.applicants.map((applicant) => [applicant.id, applicant.rating]))
  const waiting = waitingApplicants(data)

  return (
    <DashboardPage
      session={session}
      title={data.profile.company}
      summary={
        <>
          <strong className="font-semibold text-foreground">{data.profile.availableBalance}</strong> to spend,{" "}
          <strong className="font-semibold text-foreground">{data.profile.heldBalance}</strong> held in escrow
        </>
      }
      attention={attention(data)}
      nothingWaiting="Nothing is waiting for you."
      stats={data.stats}
      tabs={[
        {
          id: "applicants",
          label: "Applicants",
          count: waiting.length,
          content: () =>
            waiting.length === 0 ? (
              <EmptyState title="No applicants waiting">New applications to your open jobs show up here.</EmptyState>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {waiting.map((application) => (
                  <ApplicationCard
                    key={application.id}
                    application={application}
                    rating={ratings.get(application.freelancerId) ?? 0}
                  />
                ))}
              </div>
            ),
        },
        {
          id: "hires",
          label: "Hires",
          count: data.hires.length,
          content: () =>
            data.hires.length === 0 ? (
              <EmptyState title="No hires yet">Hire someone from your applicants to start.</EmptyState>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {data.hires.map((hire) => (
                  <HireCard key={hire.id} hire={hire} viewer="employer" />
                ))}
              </div>
            ),
        },
        {
          id: "quick",
          label: "Quick tasks",
          count: data.quickTasks.length,
          content: () => <EmployerQuickTasks tasks={data.quickTasks} />,
        },
        {
          id: "services",
          label: "Services",
          count: data.offers.length,
          content: (open) => <BrowseServices offers={data.offers} onOrdered={() => open("hires")} />,
        },
        {
          id: "hunts",
          label: "Bug hunts",
          count: data.hunts.length,
          content: () => <OwnerHunts hunts={data.hunts} findings={data.findings} />,
        },
        { id: "post", label: "Post a job", content: (open) => <PostJobForm onPosted={() => open("jobs")} /> },
        {
          id: "jobs",
          label: "Your jobs",
          count: data.jobs.length,
          content: () => (
            <div className="grid gap-6">
              {data.jobs.length === 0 && <EmptyState title="No jobs yet">Jobs you post show up here.</EmptyState>}
              <ul className="divide-y rounded-xl border bg-card empty:hidden">
                {data.jobs.map((job) => (
                  <li key={job.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-medium text-balance">{job.title}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                        {formatMoney(job.budgetMin)} to {formatMoney(job.budgetMax)}, {job.location},{" "}
                        {job.applications} {job.applications === 1 ? "applicant" : "applicants"}
                      </p>
                    </div>
                    <Pill tone={job.status === "open" ? "good" : "neutral"}>{job.status.replace("_", " ")}</Pill>
                  </li>
                ))}
              </ul>
              <Panel>
                <PanelTitle>Applications by week</PanelTitle>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={data.applicationTrend} margin={{ left: -24, right: 8 }}>
                    <XAxis dataKey="week" {...chartAxis} />
                    <YAxis allowDecimals={false} {...chartAxis} />
                    <Tooltip {...chartTooltip} />
                    <Line type="monotone" dataKey="apps" name="Applications" stroke="var(--primary)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Panel>
            </div>
          ),
        },
        {
          id: "reviews",
          label: "Reviews",
          count: data.reviews.length,
          content: () => (
            <ReviewList reviews={data.reviews} empty="Workers can review you after a job is finished and paid." />
          ),
        },
        { id: "account", label: "Account", content: () => <AccountPanel account={data.account} role={session.role} /> },
      ]}
    />
  )
}
