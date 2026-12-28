"use client"

import { useState } from "react"

/** Text fields of one form. `bind("name")` goes straight onto an input. */
export function useFields<T extends Record<string, string>>(empty: T) {
  const [fields, setFields] = useState(empty)

  return {
    fields,
    bind: (key: keyof T) => ({
      value: fields[key],
      onChange: (event: { target: { value: string } }) =>
        setFields((current) => ({ ...current, [key]: event.target.value })),
    }),
    reset: () => setFields(empty),
  }
}
