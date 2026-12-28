"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"

import { Field, Panel, PanelTitle, Select, SubmitButton } from "@/components/dashboard/primitives"
import { placeOptions } from "@/components/service-options"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAction } from "@/hooks/use-action"
import { useFields } from "@/hooks/use-fields"
import type { DemoAccount, SessionUser } from "@/lib/types"
import { cn } from "@/lib/utils"

function useSignIn() {
  const router = useRouter()
  const { run, pending } = useAction()

  const enter = async (url: string, body: object, success: string) => {
    const result = await run<{ user: SessionUser }>(url, body, success)
    if (result) router.push(result.user.dashboardPath)
  }

  return { enter, pending }
}

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const { enter, pending } = useSignIn()
  const { fields, bind } = useFields({ email: "", password: "" })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void enter("/api/auth/login", fields, "You are signed in.")
      }}
      className="grid gap-4"
    >
      <Field label="Email">
        {(id) => <Input id={id} type="email" required maxLength={254} autoComplete="username" {...bind("email")} />}
      </Field>
      <Field label="Password">
        {(id) => <Input id={id} type="password" required maxLength={128} autoComplete="current-password" {...bind("password")} />}
      </Field>
      <SubmitButton pending={pending}>Sign in</SubmitButton>
      <Button type="button" variant="link" className="justify-self-start px-0" onClick={onForgot}>
        Forgot your password?
      </Button>
    </form>
  )
}

function RecoverForm({ onBack }: { onBack: () => void }) {
  const { enter, pending } = useSignIn()
  const { fields, bind } = useFields({ email: "", code: "", password: "" })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void enter("/api/auth/recover", fields, "Your new password is set. Make a new recovery code now.")
      }}
      className="grid gap-4"
    >
      <p className="text-sm text-muted-foreground">
        Use the recovery code you saved from your account page. Without it, nobody can open the account again.
      </p>
      <Field label="Email">
        {(id) => <Input id={id} type="email" required maxLength={254} autoComplete="username" {...bind("email")} />}
      </Field>
      <Field label="Recovery code">
        {(id) => <Input id={id} required maxLength={64} autoComplete="off" autoCapitalize="characters" spellCheck={false} {...bind("code")} />}
      </Field>
      <Field label="New password" hint="At least 10 characters. A few random words work well.">
        {(id) => <Input id={id} type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...bind("password")} />}
      </Field>
      <SubmitButton pending={pending}>Set new password</SubmitButton>
      <Button type="button" variant="link" className="justify-self-start px-0" onClick={onBack}>
        Back to sign in
      </Button>
    </form>
  )
}

const ROLES = [
  { id: "freelancer", label: "I want work", hint: "Quick tasks, jobs, your own services" },
  { id: "employer", label: "I need something done", hint: "Find someone close by or online" },
] as const

function SignUpForm({ practice }: { practice: boolean }) {
  const { enter, pending } = useSignIn()
  const [role, setRole] = useState<(typeof ROLES)[number]["id"]>("freelancer")
  const { fields, bind } = useFields({ name: "", company: "", email: "", password: "", areaId: "lusaka-cbd" })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void enter("/api/auth/signup", { ...fields, role }, "Welcome to SKACE Markets.")
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Why are you here?</legend>
        {ROLES.map((option) => (
          <label
            key={option.id}
            className={cn(
              "cursor-pointer rounded-lg border p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring",
              role === option.id ? "border-primary/50 bg-primary/5" : "hover:bg-secondary/40",
            )}
          >
            <input type="radio" name="role" className="sr-only" checked={role === option.id} onChange={() => setRole(option.id)} />
            <span className="font-medium">{option.label}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{option.hint}</span>
          </label>
        ))}
      </fieldset>
      <Field label="Your name" hint="Other members can see it.">
        {(id) => <Input id={id} required minLength={2} maxLength={60} autoComplete="name" {...bind("name")} />}
      </Field>
      {role === "employer" && (
        <Field label="Business name" hint="Leave empty if this is for your home.">
          {(id) => <Input id={id} maxLength={80} autoComplete="organization" {...bind("company")} />}
        </Field>
      )}
      <Field label="Your area">
        {(id) => <Select id={id} {...bind("areaId")}>{placeOptions}</Select>}
      </Field>
      <Field label="Email" hint="Only used to sign in. Other members never see it.">
        {(id) => <Input id={id} type="email" required maxLength={254} autoComplete="username" {...bind("email")} />}
      </Field>
      <Field label="Password" hint="At least 10 characters. A few random words work well.">
        {(id) => <Input id={id} type="password" required minLength={10} maxLength={128} autoComplete="new-password" {...bind("password")} />}
      </Field>
      {practice && role === "employer" && (
        <p className="text-sm text-muted-foreground">You start with K5,000 of practice money. It is not real.</p>
      )}
      <SubmitButton pending={pending}>Create account</SubmitButton>
    </form>
  )
}

const ROLE_LABEL = { freelancer: "Workers", employer: "Employers", admin: "Admin" }

function DemoAccounts({ accounts }: { accounts: DemoAccount[] }) {
  const { enter, pending } = useSignIn()

  return (
    <Panel>
      <PanelTitle hint="Made-up people with practice money. One click signs you in.">Look around first</PanelTitle>
      <div className="grid grid-cols-1 gap-5">
        {(["freelancer", "employer", "admin"] as const).map((role) => (
          <section key={role}>
            <h3 className="mb-1 text-sm font-medium text-muted-foreground">{ROLE_LABEL[role]}</h3>
            <ul className="divide-y">
              {accounts.filter((account) => account.role === role).map((account) => (
                <li key={account.id} className="flex items-center justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium">{account.company ?? account.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{account.headline ?? account.summary}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    aria-label={`Try as ${account.company ?? account.name}`}
                    onClick={() => void enter("/api/auth/demo", { userId: account.id, demoCode: account.demoCode }, `You are ${account.name}.`)}
                  >
                    Try
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Panel>
  )
}

export function AuthPanel({ accounts }: { accounts: DemoAccount[] }) {
  const demo = accounts.length > 0
  const [forgot, setForgot] = useState(false)

  return (
    <div className={cn("grid grid-cols-1 items-start gap-6", demo ? "lg:grid-cols-2" : "mx-auto w-full max-w-lg")}>
      <Panel>
        <Tabs defaultValue="sign-up" className="gap-5">
          <TabsList className="w-full">
            <TabsTrigger value="sign-up">Create account</TabsTrigger>
            <TabsTrigger value="sign-in">Sign in</TabsTrigger>
          </TabsList>
          <TabsContent value="sign-up"><SignUpForm practice={demo} /></TabsContent>
          <TabsContent value="sign-in">
            {forgot ? <RecoverForm onBack={() => setForgot(false)} /> : <SignInForm onForgot={() => setForgot(true)} />}
          </TabsContent>
        </Tabs>
      </Panel>
      {demo && <DemoAccounts accounts={accounts} />}
    </div>
  )
}
