"use client"

import { MapPin } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"

import {
  ConfirmButton,
  EmptyState,
  Field,
  Panel,
  PanelTitle,
  Pill,
  RiskNotice,
  RiskyPostNotice,
  Select,
  SubmitButton,
  trustTone,
} from "@/components/dashboard/primitives"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { apiRequest } from "@/lib/client/api"
import type { WorkSettings } from "@/lib/matching/nearest"
import { PLACES, type PlaceId } from "@/lib/matching/places"
import { getService, QUICK_TASK_MAX_KWACHA, SERVICES, type ServiceId } from "@/lib/matching/services"
import { formatMoney } from "@/lib/money"
import type { NearbyTask, NearbyWorker, PostedQuickTask } from "@/lib/server/quick-task-service"
import { cn } from "@/lib/utils"

function ServiceOptions() {
  return (
    <>
      <optgroup label="In person">
        {SERVICES.filter((service) => !service.online).map((service) => (
          <option key={service.id} value={service.id}>{service.label}</option>
        ))}
      </optgroup>
      <optgroup label="Online">
        {SERVICES.filter((service) => service.online).map((service) => (
          <option key={service.id} value={service.id}>{service.label}</option>
        ))}
      </optgroup>
    </>
  )
}

const placeOptions = PLACES.map((place) => (
  <option key={place.id} value={place.id}>{place.label}</option>
))

function Distance({ km, about }: { km: number | null; about: "Within" | "About" }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
      {km !== null && <MapPin className="size-3.5" aria-hidden />}
      {km === null ? "Online" : km === 0 ? "In your area" : `${about} ${km} km`}
    </span>
  )
}

function useNearbyWorkers(serviceId: ServiceId, areaId: PlaceId | null, refresh: number) {
  const [state, setState] = useState<{ workers: NearbyWorker[] | null; failed: boolean }>({
    workers: null,
    failed: false,
  })

  useEffect(() => {
    let current = true
    const query = new URLSearchParams({ serviceId, ...(areaId && { areaId }) })
    setState({ workers: null, failed: false })

    apiRequest<NearbyWorker[]>(`/api/workers/nearby?${query}`)
      .then((workers) => current && setState({ workers, failed: false }))
      .catch(() => current && setState({ workers: null, failed: true }))

    return () => {
      current = false
    }
  }, [serviceId, areaId, refresh])

  return state
}

function WorkerChoice({
  checked,
  onChoose,
  children,
}: {
  checked: boolean
  onChoose: () => void
  children: React.ReactNode
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
        checked ? "border-primary/50 bg-primary/5" : "hover:bg-secondary/40",
      )}
    >
      <input
        type="radio"
        name="offered-to"
        checked={checked}
        onChange={onChoose}
        className="mt-1 size-4 shrink-0 accent-primary outline-none"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  )
}

const EMPTY_TASK = { title: "", description: "", directions: "", price: "" }

function PostQuickTask() {
  const { run, pending } = useAction()
  const [serviceId, setServiceId] = useState<ServiceId>("tank-cleaning")
  const [place, setPlace] = useState<PlaceId>("lusaka-cbd")
  const [task, setTask] = useState(EMPTY_TASK)
  const [chosen, setChosen] = useState<string | null>(null)
  const [attempts, setAttempts] = useState(0)
  const [flagged, setFlagged] = useState(false)

  const { online } = getService(serviceId)
  const areaId = online ? null : place
  const { workers, failed } = useNearbyWorkers(serviceId, areaId, attempts)
  const offeredTo = workers?.some((worker) => worker.id === chosen) ? chosen : null

  const bind = (key: keyof typeof EMPTY_TASK) => ({
    value: task[key],
    onChange: (event: { target: { value: string } }) =>
      setTask((current) => ({ ...current, [key]: event.target.value })),
  })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await run<{ flagged: boolean }>(
      "/api/quick-tasks",
      { ...task, price: Number(task.price), serviceId, areaId, offeredTo },
      "Your quick task is posted.",
    )
    // Also after a refusal: the chosen worker may have just taken other work.
    setAttempts((count) => count + 1)
    if (!result) return
    setFlagged(result.flagged)
    setTask(EMPTY_TASK)
    setChosen(null)
  }

  return (
    <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
      <Panel>
        <PanelTitle hint="For small jobs with a fixed price. The first worker to accept gets it.">
          Post a quick task
        </PanelTitle>
        {flagged && <RiskyPostNotice what="quick task" />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What do you need?">
            {(id) => (
              <Select id={id} value={serviceId} onChange={(event) => setServiceId(event.target.value as ServiceId)}>
                <ServiceOptions />
              </Select>
            )}
          </Field>
          {!online && (
            <Field label="Where?">
              {(id) => (
                <Select id={id} value={place} onChange={(event) => setPlace(event.target.value as PlaceId)}>
                  {placeOptions}
                </Select>
              )}
            </Field>
          )}
          <Field label="Task" className="sm:col-span-2">
            {(id) => <Input id={id} required minLength={8} maxLength={80} placeholder="Clean a 5,000 litre water tank" {...bind("title")} />}
          </Field>
          <Field
            label="What does done look like?"
            hint={
              serviceId === "writing-feedback"
                ? "At least 16 characters. Ask for feedback and corrections. The writing must stay your own."
                : "At least 16 characters. An admin checks this if there is a problem."
            }
            className="sm:col-span-2"
          >
            {(id) => <Textarea id={id} required minLength={16} maxLength={1000} {...bind("description")} />}
          </Field>
          <Field
            label={online ? "How will you share the details?" : "Directions"}
            hint="Only the worker who accepts can see this."
            className="sm:col-span-2"
          >
            {(id) => (
              <Input
                id={id}
                required
                minLength={8}
                maxLength={300}
                placeholder={online ? "A link to the document or files" : "Street, house number and a landmark"}
                {...bind("directions")}
              />
            )}
          </Field>
          <Field
            label="Price (K)"
            hint={`Up to ${QUICK_TASK_MAX_KWACHA.toLocaleString("en")}. It leaves your wallet and is held when a worker accepts.`}
            className="sm:col-span-2"
          >
            {(id) => <Input id={id} type="number" required min={0.01} step={0.01} max={QUICK_TASK_MAX_KWACHA} {...bind("price")} />}
          </Field>
          <SubmitButton pending={pending} disabled={!workers && !failed} className="sm:justify-self-start">Post quick task</SubmitButton>
        </div>
      </Panel>

      <Panel>
        <fieldset className="min-w-0">
          <legend className="font-semibold">{online ? "Who is free" : "Closest workers"}</legend>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {online
              ? "Most trusted first."
              : "Closest first, by straight line between areas. Roads take longer."}
          </p>
          <p className="sr-only" role="status">
            {workers && `${workers.length} ${workers.length === 1 ? "worker" : "workers"} found`}
          </p>
          <div className="grid gap-2">
            <WorkerChoice checked={!offeredTo} onChoose={() => setChosen(null)}>
              <span className="font-medium">Anyone suitable</span>
              <span className="block text-sm text-muted-foreground">The fastest way to get help.</span>
            </WorkerChoice>
            {workers?.map((worker) => (
              <WorkerChoice key={worker.id} checked={offeredTo === worker.id} onChoose={() => setChosen(worker.id)}>
                <span className="flex items-start justify-between gap-3">
                  <span className="font-medium">{worker.name}</span>
                  <Pill tone={trustTone(worker.trustScore)}>Trust {worker.trustScore}</Pill>
                </span>
                <span className="block text-sm text-muted-foreground">{worker.headline}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground tabular-nums">
                  <Distance km={worker.withinKm} about="Within" />
                  {worker.rating > 0 && <span>{worker.rating.toFixed(1)} of 5</span>}
                  <span>{worker.jobsDone} jobs done</span>
                </span>
              </WorkerChoice>
            ))}
            {workers?.length === 0 && (
              <p className="p-3 text-sm text-muted-foreground">
                No one free offers this {online ? "right now" : "near you right now"}. You can still post it,
                and a worker will see it when they become free.
              </p>
            )}
            {!workers && !failed && <p className="p-3 text-sm text-muted-foreground">Looking for workers.</p>}
            {failed && (
              <p className="p-3 text-sm text-amber-300">
                The list could not be loaded. You can still post to anyone suitable.
              </p>
            )}
          </div>
        </fieldset>
      </Panel>
    </form>
  )
}

export function EmployerQuickTasks({ tasks }: { tasks: PostedQuickTask[] }) {
  const { run, pending } = useAction()

  return (
    <div className="grid gap-6">
      {tasks.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Waiting for a worker</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {tasks.map((task) => (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-balance">{task.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                    {formatMoney(task.price)}, {task.service}, {task.area ?? "online"}, {task.postedLabel}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {task.offeredToName ? `Offered to ${task.offeredToName}` : "Open to anyone suitable"}
                  </p>
                  {!task.covered && (
                    <p className="mt-0.5 text-sm text-amber-300">
                      Workers cannot see this. Your wallet no longer covers the price.
                    </p>
                  )}
                </div>
                <ConfirmButton
                  variant="outline"
                  size="sm"
                  pending={pending}
                  title={`Cancel ${task.title}?`}
                  description="Workers will no longer see it. No money has been held."
                  confirmLabel="Cancel this task"
                  onConfirm={() => void run("/api/quick-tasks/cancel", { taskId: task.id }, "Quick task cancelled.")}
                >
                  Cancel task
                </ConfirmButton>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PostQuickTask />
    </div>
  )
}

function WorkSettingsForm({ settings }: { settings: WorkSettings | null }) {
  const { run, pending } = useAction()
  const [areaId, setAreaId] = useState<PlaceId>(settings?.areaId ?? "lusaka-cbd")
  const [travelKm, setTravelKm] = useState(String(settings?.travelKm ?? 10))
  const [available, setAvailable] = useState(settings?.available ?? true)
  const [services, setServices] = useState<ServiceId[]>(settings?.services ?? [])
  const doesLocalWork = services.some((service) => !getService(service).online)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(
      "/api/work-settings",
      { areaId, travelKm: Number(travelKm), available, services },
      available ? "Saved. You will see tasks that fit." : "Saved. You will not get quick tasks.",
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <label className="flex items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={available}
          onChange={(event) => setAvailable(event.target.checked)}
          className="size-4 accent-primary"
        />
        I am free for quick tasks
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your area" hint="Customers see a rough distance, so they may guess your area. Never enter an address here.">
          {(id) => (
            <Select id={id} value={areaId} onChange={(event) => setAreaId(event.target.value as PlaceId)}>
              {placeOptions}
            </Select>
          )}
        </Field>
        <Field label="How far you will travel (km)" hint={doesLocalWork ? undefined : "Only used for work in person."}>
          {(id) => (
            <Input
              id={id}
              type="number"
              required
              min={0}
              max={100}
              step={1}
              value={travelKm}
              onChange={(event) => setTravelKm(event.target.value)}
            />
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">What you do (up to 8)</legend>
        <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => {
            const checked = services.includes(service.id)
            return (
              <label key={service.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && services.length >= 8}
                  onChange={() =>
                    setServices((current) =>
                      checked ? current.filter((id) => id !== service.id) : [...current, service.id],
                    )
                  }
                  className="size-4 accent-primary"
                />
                {service.label}
              </label>
            )
          })}
        </div>
      </fieldset>
      <SubmitButton pending={pending} disabled={services.length === 0} className="justify-self-start">
        Save
      </SubmitButton>
    </form>
  )
}

function QuickTaskCard({ task, onAccepted }: { task: NearbyTask; onAccepted: () => void }) {
  const { run, pending } = useAction()
  const price = formatMoney(task.price)

  const accept = async () => {
    if (await run("/api/quick-tasks/accept", { taskId: task.id }, `It is yours. ${price} is held for you.`)) {
      onAccepted()
    }
  }

  return (
    <article className="grid content-start gap-4 rounded-xl border bg-card p-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-balance">{task.title}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {task.company}, {task.service.toLowerCase()}, {task.postedLabel}
          </p>
        </div>
        {task.offeredToYou && <Pill tone="good">Offered to you</Pill>}
      </header>
      <RiskNotice check={task.scamCheck} />
      <p className="text-pretty">{task.description}</p>
      <footer className="flex items-center justify-between gap-4 border-t pt-4">
        <div>
          <p className="text-lg font-semibold tabular-nums">{price}</p>
          <Distance km={task.distanceKm} about="About" />
        </div>
        <ConfirmButton
          pending={pending}
          variant={task.scamCheck.level === "low" ? "default" : "outline"}
          title={`Take this task for ${price}?`}
          description={`${price} is held for you as soon as you accept. You then see the directions, and are paid when ${task.company} accepts the work.`}
          confirmLabel="Take task"
          onConfirm={() => void accept()}
        >
          Accept
        </ConfirmButton>
      </footer>
    </article>
  )
}

export function WorkerQuickTasks({
  tasks,
  settings,
  onAccepted,
}: {
  tasks: NearbyTask[]
  settings: WorkSettings | null
  onAccepted: () => void
}) {
  const place = settings && PLACES.find((item) => item.id === settings.areaId)
  // Decided once, so saving for the first time does not close the form under the user.
  const [openAtStart] = useState(!settings)

  return (
    <div className="grid gap-6">
      {tasks.length === 0 ? (
        <EmptyState title="No quick tasks for you right now">
          {!settings
            ? "Say where you work and what you do, and tasks near you will show up here."
            : !settings.available
              ? "You are marked as not free. Change that below to see tasks."
              : "New tasks that fit show up here. If you have a quick task in progress, send that work first."}
        </EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {tasks.map((task) => (
            <QuickTaskCard key={task.id} task={task} onAccepted={onAccepted} />
          ))}
        </div>
      )}
      <Panel>
        <details open={openAtStart}>
          <summary className="cursor-pointer rounded font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Where and how you work
            {settings && place && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {settings.available ? `Free, ${place.label}, up to ${settings.travelKm} km` : "Not free"}
              </span>
            )}
          </summary>
          <div className="mt-5">
            <WorkSettingsForm settings={settings} />
          </div>
        </details>
      </Panel>
    </div>
  )
}
