"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { ApiClientError, postJson } from "@/lib/client/api"

function explain(error: unknown) {
  if (error instanceof ApiClientError) {
    const [field, messages] = Object.entries(error.fieldErrors ?? {})[0] ?? []
    return field && messages?.length ? `${field}: ${messages[0]}` : error.message
  }

  return "We could not confirm this. Refresh the page and check before you try again."
}

/** Sends one change at a time, reports the outcome, and refreshes the page data. */
export function useAction() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function run<TResponse>(url: string, body: object, success: string) {
    setPending(true)

    try {
      const data = await postJson<TResponse, object>(url, body)
      toast.success(success)
      router.refresh()
      return data
    } catch (error) {
      toast.error(explain(error), { duration: 8000 })
      return null
    } finally {
      setPending(false)
    }
  }

  return { run, pending }
}
