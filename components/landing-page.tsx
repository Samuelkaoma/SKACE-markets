import Link from "next/link"

import { DashboardTopbar } from "@/components/dashboard-topbar"
import { TrustPill } from "@/components/dashboard/primitives"
import { ScamChecker } from "@/components/scam-checker"
import { Button } from "@/components/ui/button"
import type { HomeOverview } from "@/lib/server/dashboard-service"
import type { SessionUser } from "@/lib/types"

const WAYS = [
  { title: "Quick tasks", text: "Small jobs near you at a fixed price. Clean a tank, fix a tap, run an errand. The first to accept gets it." },
  { title: "Services", text: "List what you do and your price, from house plans to programming. Customers order it as it is." },
  { title: "Longer jobs", text: "Apply with your own price, in trades, field work, offices or online." },
  { title: "Bug hunts", text: "Find problems in apps and sites. The reward is held first, and proof is what gets you paid." },
]

const STEPS = [
  { title: "Agree", text: "You both see the same price and the same description of the work." },
  { title: "Hold", text: "The money leaves the customer's wallet and is held before work starts." },
  { title: "Pay", text: "The customer accepts the work and the worker is paid. If they disagree, an admin decides." },
]

export function LandingPage({ overview, session }: { overview: HomeOverview; session: SessionUser | null }) {
  const start = session?.dashboardPath ?? "/auth"

  return (
    <>
      <DashboardTopbar session={session} />
      <main>
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
            Work near you, paid when it is done.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground text-pretty">
            Find someone close by for a job at home, or someone online for a job on a screen. The money is held
            before work starts, so nobody works for free.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild><Link href={start}>{session ? "Go to your work" : "Get started"}</Link></Button>
            <Button size="lg" variant="outline" asChild><Link href="/forum">Read the forum</Link></Button>
          </div>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight">Four ways to earn</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {WAYS.map((way) => (
                <div key={way.title}>
                  <dt className="font-semibold">{way.title}</dt>
                  <dd className="mt-1 text-muted-foreground text-pretty">{way.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Where the money is</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t-2 border-primary pt-4">
                <h3 className="font-semibold">{index + 1}. {step.title}</h3>
                <p className="mt-1 text-muted-foreground text-pretty">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Is this offer a scam?</h2>
              <p className="mt-2 max-w-md text-muted-foreground text-pretty">
                Check any job offer here, even one from WhatsApp or Facebook. You do not need an account.
              </p>
            </div>
            <ScamChecker />
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Open jobs</h2>
            {overview.featuredJobs.length === 0 && <p className="mt-4 text-muted-foreground">No open jobs yet. Post the first one.</p>}
            <ul className="mt-4 divide-y">
              {overview.featuredJobs.map((job) => (
                <li key={job.id} className="py-4">
                  <p className="font-medium text-balance">{job.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">{job.company}, {job.location}, {job.budget}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Workers</h2>
            {overview.featuredFreelancers.length === 0 && <p className="mt-4 text-muted-foreground">No workers yet. Join and be the first.</p>}
            <ul className="mt-4 divide-y">
              {overview.featuredFreelancers.map((worker) => (
                <li key={worker.id} className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <p className="font-medium">{worker.name}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{worker.headline}, {worker.location}</p>
                  </div>
                  <TrustPill score={worker.trustScore} jobsDone={worker.jobsDone} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <footer className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
          SKACE Markets is a working preview. Money in it is simulated, and no real payments are made.
        </p>
      </footer>
    </>
  )
}
