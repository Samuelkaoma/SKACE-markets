"use client"

import type { FormEvent } from "react"

import { Field, Panel, PanelTitle, SubmitButton } from "@/components/dashboard/primitives"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/hooks/use-action"
import { useFields } from "@/hooks/use-fields"
import type { AccountProfile } from "@/lib/server/account-service"
import type { UserRole } from "@/lib/types"

function ProfileForm({ account, role }: { account: AccountProfile; role: UserRole }) {
  const { run, pending } = useAction()
  const { fields, bind } = useFields({
    name: account.name,
    headline: account.headline,
    bio: account.bio,
    skills: account.skills.join(", "),
    company: account.company,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const skills = fields.skills.split(",").map((skill) => skill.trim()).filter(Boolean)
    void run("/api/account/profile", { ...fields, skills }, "Your profile is saved.")
  }

  return (
    <Panel>
      <PanelTitle hint="Other members can see this. Leave out phone numbers and addresses.">Your profile</PanelTitle>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Name">
          {(id) => <Input id={id} required minLength={2} maxLength={60} autoComplete="name" {...bind("name")} />}
        </Field>
        {role === "employer" && (
          <Field label="Business name" hint="Leave empty to use your own name.">
            {(id) => <Input id={id} maxLength={80} autoComplete="organization" {...bind("company")} />}
          </Field>
        )}
        {role === "freelancer" && (
          <>
            <Field label="What you do, in one line">
              {(id) => <Input id={id} maxLength={80} placeholder="Plumber and water tank cleaner" {...bind("headline")} />}
            </Field>
            <Field label="Skills" hint="Separate them with commas. Jobs are matched to these.">
              {(id) => <Input id={id} maxLength={400} {...bind("skills")} />}
            </Field>
            <Field label="About you">
              {(id) => <Textarea id={id} maxLength={600} {...bind("bio")} />}
            </Field>
          </>
        )}
        <SubmitButton pending={pending} className="justify-self-start">Save profile</SubmitButton>
      </form>
    </Panel>
  )
}

function PasswordForm() {
  const { run, pending } = useAction()
  const { fields, bind, reset } = useFields({ current: "", next: "" })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await run("/api/account/password", fields, "Password changed. Other devices are signed out.")) reset()
  }

  return (
    <Panel>
      <PanelTitle hint="This signs you out on every other device.">Change password</PanelTitle>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Current password">
          {(id) => <Input id={id} type="password" required maxLength={128} autoComplete="current-password" {...bind("current")} />}
        </Field>
        <Field label="New password" hint="At least 10 characters. A few random words work well.">
          {(id) => <Input id={id} type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...bind("next")} />}
        </Field>
        <SubmitButton pending={pending} className="justify-self-start">Change password</SubmitButton>
      </form>
    </Panel>
  )
}

export function AccountPanel({ account, role }: { account: AccountProfile; role: UserRole }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {role !== "admin" && <ProfileForm account={account} role={role} />}
      {account.hasPassword ? (
        <PasswordForm />
      ) : (
        <Panel>
          <PanelTitle>Password</PanelTitle>
          <p className="text-sm text-muted-foreground">This is a demo account. It signs in with one click.</p>
        </Panel>
      )}
    </div>
  )
}
