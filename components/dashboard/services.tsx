"use client"

import { useState, type FormEvent } from "react"

import {
  EmptyState,
  Field,
  Panel,
  PanelTitle,
  Pill,
  RiskNotice,
  RiskyPostNotice,
  Select,
  SubmitButton,
  TrustPill,
} from "@/components/dashboard/primitives"
import { RatingButton } from "@/components/rating-button"
import { ReportButton } from "@/components/report-button"
import { placeOptions, ServiceOptions } from "@/components/service-options"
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
import type { PlaceId } from "@/lib/matching/places"
import { getService, type ServiceId } from "@/lib/matching/services"
import { formatMoney, toKwacha } from "@/lib/money"
import type { ListedOffer, Offer } from "@/lib/server/offer-service"

const inDays = (days: number) => `${days} ${days === 1 ? "day" : "days"}`

function OrderDialog({ offer, onOrdered }: { offer: ListedOffer; onOrdered: () => void }) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  const [areaId, setAreaId] = useState<PlaceId>("lusaka-cbd")
  const { fields, bind } = useFields({ brief: "", directions: "" })
  const { online } = getService(offer.serviceId)
  const price = formatMoney(offer.price)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const ordered = await run(
      "/api/offers/order",
      { ...fields, offerId: offer.id, price: toKwacha(offer.price), areaId: online ? null : areaId },
      `Ordered. ${price} is held until you accept the work.`,
    )
    if (!ordered) return
    setOpen(false)
    onOrdered()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={offer.scamCheck.level === "low" ? "default" : "outline"}>Order</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Order from {offer.workerName}</DialogTitle>
          <DialogDescription>
            {price} leaves your wallet now and is held until you accept the work. If {offer.workerName} cannot
            do it, they hand it back and you get it all back.
          </DialogDescription>
        </DialogHeader>
        <RiskNotice check={offer.scamCheck} />
        <form onSubmit={submit} className="grid gap-4">
          <Field
            label="What do you need?"
            hint={
              offer.serviceId === "writing-feedback"
                ? "Ask for feedback and corrections. The writing must stay your own."
                : "At least 16 characters. An admin checks this if there is a problem."
            }
          >
            {(id) => <Textarea id={id} required minLength={16} maxLength={1500} {...bind("brief")} />}
          </Field>
          {!online && (
            <Field label="Where?">
              {(id) => (
                <Select id={id} value={areaId} onChange={(event) => setAreaId(event.target.value as PlaceId)}>
                  {placeOptions}
                </Select>
              )}
            </Field>
          )}
          <Field label={online ? "How will you share the details?" : "Directions"} hint="Only this worker sees it.">
            {(id) => <Input id={id} required minLength={8} maxLength={300} {...bind("directions")} />}
          </Field>
          <SubmitButton pending={pending}>Order and hold {price}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function BrowseServices({ offers, onOrdered }: { offers: ListedOffer[]; onOrdered: () => void }) {
  const [serviceId, setServiceId] = useState<ServiceId | "">("")
  const shown = offers.filter((offer) => !serviceId || offer.serviceId === serviceId)

  return (
    <div className="grid gap-5">
      <Field label="Show" className="max-w-xs">
        {(id) => (
          <Select id={id} value={serviceId} onChange={(event) => setServiceId(event.target.value as ServiceId)}>
            <option value="">Every service</option>
            <ServiceOptions />
          </Select>
        )}
      </Field>
      {shown.length === 0 ? (
        <EmptyState title="Nobody offers this yet">Post it as a quick task, and a worker can come to you.</EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {shown.map((offer) => (
            <article key={offer.id} className="grid content-start gap-4 rounded-xl border bg-card p-5">
              <header className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-semibold text-balance break-words">{offer.title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {offer.workerName}, {getService(offer.serviceId).label.toLowerCase()}
                  </p>
                  <RatingButton userId={offer.workerId} name={offer.workerName} rating={offer.rating} />
                </div>
                <TrustPill score={offer.trustScore} jobsDone={offer.jobsDone} />
              </header>
              <RiskNotice check={offer.scamCheck} />
              <p className="text-pretty break-words whitespace-pre-line">{offer.description}</p>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <p>
                  <span className="text-lg font-semibold tabular-nums">{formatMoney(offer.price)}</span>{" "}
                  <span className="text-sm text-muted-foreground">in {inDays(offer.deliveryDays)}</span>
                </p>
                <div className="flex gap-1">
                  <ReportButton kind="offer" id={offer.id} what="this service" />
                  <OrderDialog offer={offer} onOrdered={onOrdered} />
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

const EMPTY_OFFER = { title: "", description: "", price: "", deliveryDays: "3" }

export function WorkerServices({ offers }: { offers: Offer[] }) {
  const { run, pending } = useAction()
  const [serviceId, setServiceId] = useState<ServiceId>("programming")
  const [flagged, setFlagged] = useState(false)
  const { fields, bind, reset } = useFields(EMPTY_OFFER)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const result = await run<{ flagged: boolean }>(
      "/api/offers",
      { ...fields, serviceId, price: Number(fields.price), deliveryDays: Number(fields.deliveryDays) },
      "Your service is listed.",
    )
    if (!result) return
    setFlagged(result.flagged)
    reset()
  }

  return (
    <div className="grid gap-6">
      {offers.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card">
          {offers.map((offer) => (
            <li key={offer.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-medium text-balance break-words">{offer.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                  {formatMoney(offer.price)}, {getService(offer.serviceId).label}, in {inDays(offer.deliveryDays)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Pill tone={offer.status === "active" ? "good" : "neutral"}>
                  {offer.status === "active" ? "Listed" : "Paused"}
                </Pill>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    void run(
                      "/api/offers/status",
                      { offerId: offer.id, active: offer.status !== "active" },
                      offer.status === "active" ? "Paused. Customers cannot order it." : "Listed again.",
                    )
                  }
                >
                  {offer.status === "active" ? "Pause" : "List again"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Panel className="max-w-2xl">
        <PanelTitle hint="Customers order at your price, and the money is held before you start.">
          List a service
        </PanelTitle>
        {flagged && <RiskyPostNotice what="service" />}
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Kind of work" className="sm:col-span-2">
            {(id) => (
              <Select id={id} value={serviceId} onChange={(event) => setServiceId(event.target.value as ServiceId)}>
                <ServiceOptions />
              </Select>
            )}
          </Field>
          <Field label="What you offer" className="sm:col-span-2">
            {(id) => <Input id={id} required minLength={8} maxLength={80} placeholder="Draw a two bedroom house plan" {...bind("title")} />}
          </Field>
          <Field label="What the customer gets" hint="At least 30 characters. Say what is included and what is not." className="sm:col-span-2">
            {(id) => <Textarea id={id} required minLength={30} maxLength={1500} className="min-h-28" {...bind("description")} />}
          </Field>
          <Field label="Price (K)">
            {(id) => <Input id={id} type="number" required min={0.01} step={0.01} max={100_000} {...bind("price")} />}
          </Field>
          <Field label="Days to finish">
            {(id) => <Input id={id} type="number" required min={1} max={90} {...bind("deliveryDays")} />}
          </Field>
          <SubmitButton pending={pending} className="sm:justify-self-start">List service</SubmitButton>
        </form>
      </Panel>
    </div>
  )
}
