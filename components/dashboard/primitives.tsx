"use client"

import { ArrowRight, LoaderCircle, ShieldAlert, Star, TriangleAlert } from "lucide-react"
import { useId, type ComponentProps, type ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { DashboardMetric, ReceivedReview } from "@/lib/server/dashboard-service"
import type { ScamResult } from "@/lib/types"
import { cn } from "@/lib/utils"

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-xl border bg-card p-5", className)} {...props} />
}

export function PanelTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-balance">{children}</h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground text-pretty">{hint}</p>}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground text-pretty">{children}</p>
    </div>
  )
}

export function StatRow({ stats }: { stats: DashboardMetric[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col bg-card p-4">
          <dt className="text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{stat.value}</dd>
          <dd
            className={cn(
              "mt-1 text-xs",
              stat.changeType === "negative" ? "text-amber-300" : "text-muted-foreground",
            )}
          >
            {stat.change}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const TONES = {
  neutral: "bg-secondary text-secondary-foreground",
  good: "bg-emerald-500/10 text-emerald-300",
  warn: "bg-amber-500/10 text-amber-300",
  bad: "bg-red-500/10 text-red-300",
}

export function Pill({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  )
}

export function trustTone(score: number) {
  return score >= 80 ? "good" : score >= 60 ? "warn" : "bad"
}

/** A new worker has no score to judge yet, so a low number would be unfair. */
export function TrustPill({ score, jobsDone }: { score: number; jobsDone: number }) {
  return jobsDone === 0 ? <Pill>New here</Pill> : <Pill tone={trustTone(score)}>Trust {score}</Pill>
}

export interface AttentionItem {
  id: string
  text: string
  tab: string
}

export function AttentionList({
  items,
  onOpen,
  empty,
}: {
  items: AttentionItem[]
  onOpen: (tab: string) => void
  empty: string
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>
  }

  return (
    <ul className="divide-y overflow-hidden rounded-xl border border-primary/30 bg-primary/5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item.tab)}
            className="group flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {item.text}
            <ArrowRight className="size-4 shrink-0 text-primary transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Shown to the person who could be scammed. It never claims that something is safe. */
export function RiskNotice({ check }: { check: ScamResult }) {
  if (check.level === "low") return null

  const serious = check.level !== "medium"
  const Icon = serious ? ShieldAlert : TriangleAlert

  return (
    <div
      role="note"
      className={cn(
        "flex gap-3 rounded-lg border p-3 text-sm",
        serious ? "border-red-500/30 bg-red-500/10" : "border-amber-500/30 bg-amber-500/10",
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", serious ? "text-red-300" : "text-amber-300")} />
      <div>
        <p className="font-medium">{serious ? "This looks like a scam" : "Be careful with this one"}</p>
        <p className="mt-0.5 text-muted-foreground">{check.reason}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-muted-foreground">
          {check.recommendedActions.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function SubmitButton({ pending, children, ...props }: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  )
}

/** For steps that move money and cannot be undone. Cancel has focus when it opens. */
export function ConfirmButton({
  title,
  description,
  confirmLabel,
  onConfirm,
  pending,
  children,
  ...props
}: ComponentProps<typeof Button> & {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  pending: boolean
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" {...props} disabled={pending || props.disabled}>
          {pending && <LoaderCircle className="animate-spin" />}
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string
  hint?: string
  children: (id: string) => ReactNode
  className?: string
}) {
  const id = useId()

  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    />
  )
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            "size-4",
            value <= rating ? "fill-amber-300 text-amber-300" : "text-muted-foreground/40",
          )}
        />
      ))}
    </span>
  )
}

export function ReviewList({ reviews, empty }: { reviews: ReceivedReview[]; empty: string }) {
  if (reviews.length === 0) {
    return <EmptyState title="No reviews yet">{empty}</EmptyState>
  }

  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {reviews.map((review) => (
        <li key={review.id} className="rounded-xl border bg-card p-5">
          <Stars rating={review.rating} />
          <blockquote className="mt-3 text-pretty">{review.comment}</blockquote>
          <p className="mt-3 text-sm text-muted-foreground">
            {review.authorName}, for {review.jobTitle}
          </p>
        </li>
      ))}
    </ul>
  )
}

export const chartAxis = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false }

export const chartTooltip = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
  },
  itemStyle: { color: "var(--foreground)" },
  cursor: { fill: "var(--secondary)", opacity: 0.4 },
}

/** Tells the person who posted that their own wording was flagged. */
export function RiskyPostNotice({ what }: { what: string }) {
  return (
    <div role="alert" className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
      <p className="font-medium">Your {what} is posted, but its wording looks risky.</p>
      <p className="mt-1 text-muted-foreground">
        People see a warning on it, and the admin has been told. Never ask for fees or deposits, and
        keep chat and payment on SKACE.
      </p>
    </div>
  )
}
