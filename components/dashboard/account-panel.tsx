"use client"

import { useState, type FormEvent } from "react"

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

function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const { run, pending } = useAction()
  const { fields, bind, reset } = useFields({ current: "", next: "" })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const success = "Password changed. Other devices are signed out. Any recovery code you had no longer works."
    if (!(await run("/api/account/password", fields, success))) return
    reset()
    onChanged()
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

function RecoveryCodeForm({ hasCode }: { hasCode: boolean }) {
  const { run, pending } = useAction()
  const { fields, bind, reset } = useFields({ password: "" })
  const [code, setCode] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setCode("")
    const result = await run<{ code: string }>("/api/account/recovery-code", fields, "Your recovery code is ready.")
    if (!result) return
    setCode(result.code)
    reset()
  }

  return (
    <Panel>
      <PanelTitle hint="The only way back in if you forget your password. It works once.">Recovery code</PanelTitle>
      {code && (
        <div className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-4" role="status">
          <p className="font-mono text-lg font-semibold break-words select-all">{code}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Write this down and keep it safe. It is shown only now. Never give it to anyone, not even an admin.
          </p>
        </div>
      )}
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Your password" hint={hasCode ? "You have a code. If you did not save it, make a new one. That stops the old one." : "You do not have a code yet."}>
          {(id) => <Input id={id} type="password" required maxLength={128} autoComplete="current-password" {...bind("password")} />}
        </Field>
        <SubmitButton pending={pending} variant={hasCode ? "outline" : "default"} className="justify-self-start">
          {hasCode ? "Make a new code" : "Make a recovery code"}
        </SubmitButton>
      </form>
    </Panel>
  )
}

/** A reminder for anyone who would lose the account with the password. */
export const recoveryReminder = (account: AccountProfile) =>
  account.hasPassword && !account.hasRecoveryCode
    ? [{ id: "recovery", tab: "account", text: "Make a recovery code, so you can get back in if you forget your password" }]
    : []

export function AccountPanel({ account, role }: { account: AccountProfile; role: UserRole }) {
  // Changing the password ends the code, so a code still on screen must go too.
  const [changes, setChanges] = useState(0)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {role !== "admin" && <ProfileForm account={account} role={role} />}
      {account.hasPassword ? (
        <>
          <PasswordForm onChanged={() => setChanges((count) => count + 1)} />
          <RecoveryCodeForm key={changes} hasCode={account.hasRecoveryCode} />
        </>
      ) : (
        <Panel>
          <PanelTitle>Password</PanelTitle>
          <p className="text-sm text-muted-foreground">This is a demo account. It signs in with one click.</p>
        </Panel>
      )}
    </div>
  )
}
