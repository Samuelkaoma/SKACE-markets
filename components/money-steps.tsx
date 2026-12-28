"use client"

import { Check } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const PLACES = ["Customer", "Held", "Worker"] as const

const STEPS = [
  {
    at: 0,
    title: "You agree on K350",
    text: "Both of you see the same price and the same description of the work.",
    next: "Hold the money",
  },
  {
    at: 1,
    title: "K350 is held",
    text: "It has left the customer, but the worker cannot spend it yet. Now the work can start.",
    next: "Accept the work",
  },
  {
    at: 2,
    title: "The worker is paid",
    text: "The customer accepted the work. If they had disagreed, an admin would have decided.",
    next: "Start again",
  },
] as const

/** Shows how held money works by letting people press the same steps they will use later. */
export function MoneySteps() {
  const [index, setIndex] = useState(0)
  const step = STEPS[index]

  return (
    <section aria-label="How held money works, an example" className="rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">Clean a water tank, Chilenje</h2>
        <p className="shrink-0 text-sm text-muted-foreground">Example</p>
      </div>

      <div className="mt-6">
        <div className="grid grid-cols-3 text-center text-sm" aria-hidden>
          {PLACES.map((place, position) => (
            <span
              key={place}
              className={cn("transition-colors", position === step.at ? "font-medium text-foreground" : "text-muted-foreground")}
            >
              {place}
            </span>
          ))}
        </div>
        <div className="relative mt-2 h-14 rounded-xl bg-muted" aria-hidden>
          <div
            className="absolute inset-y-0 left-0 w-1/3 p-1.5 transition-transform duration-250 motion-reduce:transition-none"
            style={{ transform: `translateX(${step.at * 100}%)` }}
          >
            <div
              className={cn(
                "flex h-full items-center justify-center gap-1.5 rounded-lg font-semibold tabular-nums transition-colors duration-250",
                step.at === 1 ? "bg-held text-background" : "bg-primary text-primary-foreground",
              )}
            >
              {step.at === 2 && <Check className="size-4 animate-in fade-in-0 zoom-in-90 duration-200" />}
              K350
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 min-h-24" aria-live="polite">
        <div key={index} className="animate-in fade-in-0 duration-200">
          <p className="font-semibold">{step.title}</p>
          <p className="mt-1 text-muted-foreground text-pretty">{step.text}</p>
        </div>
      </div>

      <Button
        variant="outline"
        className="mt-2 w-full"
        onClick={() => setIndex((index + 1) % STEPS.length)}
      >
        {step.next}
      </Button>
    </section>
  )
}
