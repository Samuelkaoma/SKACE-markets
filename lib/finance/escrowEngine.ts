import { randomUUID } from "node:crypto"

import { ensure } from "@/lib/domain/errors"
import { formatMoney, ngwee, type Ngwee } from "@/lib/money"
import type { EscrowSimulationResult } from "@/lib/types"

export function createEscrowHold(amount: Ngwee) {
  return {
    holdReference: `ESC-${randomUUID().slice(0, 13).toUpperCase()}`,
    releaseEta: "Funds release after milestone approval or dispute clearance.",
    message: `${formatMoney(amount)} is now secured in SKACE Escrow.`,
  }
}

/** Landing page demo. It shows what a hold would do and stores nothing. */
export function simulateEscrowLock(amount: Ngwee, balance: Ngwee): EscrowSimulationResult {
  ensure(amount > 0, "rejected", "Escrow amount must be greater than zero.")
  ensure(balance >= amount, "rejected", "Insufficient Kwacha balance in SKACE Wallet.")

  return {
    success: true,
    amount,
    newBalance: ngwee(balance - amount),
    escrowStatus: "LOCKED",
    ...createEscrowHold(amount),
  }
}
