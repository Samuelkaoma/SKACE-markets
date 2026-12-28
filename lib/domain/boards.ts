import { SERVICES, type ServiceId } from "@/lib/matching/services"

/** One board per trade, plus three for everyone. */
export const BOARDS = [
  { id: "general", label: "General", hint: "Anything about working in Zambia." },
  { id: "safety", label: "Scams and safety", hint: "Warn others and ask before you pay." },
  { id: "bug-hunting", label: "Bug hunting", hint: "Finding and proving problems in software." },
  ...SERVICES.map(({ id, label }) => ({ id, label, hint: `Questions and tips about ${label.toLowerCase()}.` })),
]

export type BoardId = "general" | "safety" | "bug-hunting" | ServiceId

export const BOARD_IDS = BOARDS.map((board) => board.id) as [BoardId, ...BoardId[]]

export const getBoard = (id: string) => BOARDS.find((board) => board.id === id) ?? null
