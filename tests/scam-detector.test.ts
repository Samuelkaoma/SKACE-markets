import assert from "node:assert/strict"
import { test } from "node:test"

import { analyzeContentForScam, scanJob } from "@/lib/ai/scamDetector"
import { applicationSeeds, jobPostings } from "@/lib/data/demo-workflows"

const level = (text: string) => analyzeContentForScam(text).level

test("common scams are caught, however they are punctuated", () => {
  assert.equal(level("Pay a security deposit, then message us on Telegram"), "high")
  assert.equal(level("UP-FRONT   fee!! Send OTP. WhatsApp only."), "critical")
  assert.equal(level("Contact me on What\u200bsApp"), "medium")
})

test("honest wording is left alone", () => {
  for (const text of [
    "Urgent: electrician needed immediately for a factory shift.",
    "Accountant with investment banking experience.",
    "The admin me and my team use needs a rebuild.",
    "We never charge a registration fee or security deposit.",
    "No upfront fees. You don't pay first and we won't ask for a security deposit.",
  ]) {
    assert.equal(level(text), "low", text)
  }
})

test("a refusal does not hide a real demand", () => {
  assert.equal(level("Never late payments! Send a security deposit on Telegram"), "high")
  assert.equal(level("No experience needed, pay a registration fee on WhatsApp"), "high")
  assert.equal(level("No upfront fee. Just a security deposit on WhatsApp"), "high")
})

test("every field a poster can type is scanned, but a tool is only a tool", () => {
  const job = { title: "Shop help", description: "Help in a shop", location: "Lusaka", tags: [], certifications: [], tools: [] }

  assert.equal(scanJob({ ...job, location: "WhatsApp me, pay security deposit first" }).level, "high")
  assert.equal(scanJob({ ...job, tools: ["WhatsApp Business"] }).level, "low")
})

test("none of the demo jobs or applications look like scams", () => {
  for (const job of jobPostings) assert.equal(scanJob(job).level, "low", job.title)
  for (const { id, coverLetter } of applicationSeeds) assert.equal(level(coverLetter), "low", id)
})
