/**
 * Money is held as a whole number of ngwee (100 ngwee = 1 kwacha), never as a float.
 *
 * `Ngwee` is a branded type: a plain number cannot be passed where money is expected,
 * so mixing up kwacha and ngwee is a compile error instead of a 100x payout.
 */
export type Ngwee = number & { readonly __unit: "ngwee" }

const NGWEE_PER_KWACHA = 100

export function ngwee(value: number): Ngwee {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Money must be a whole number of ngwee, got ${value}.`)
  }

  return value as Ngwee
}

/** True when a kwacha figure has no fraction of a ngwee. */
export function isWholeNgwee(kwachaAmount: number) {
  const scaled = kwachaAmount * NGWEE_PER_KWACHA
  return Math.abs(scaled - Math.round(scaled)) < 1e-6
}

export function kwacha(value: number): Ngwee {
  if (!isWholeNgwee(value)) {
    throw new RangeError(`${value} kwacha has a fraction of a ngwee.`)
  }

  return ngwee(Math.round(value * NGWEE_PER_KWACHA))
}

/** For form fields and chart axes only. Do not do arithmetic on the result. */
export function toKwacha(amount: Ngwee): number {
  return amount / NGWEE_PER_KWACHA
}

export function sumMoney(amounts: Iterable<Ngwee>): Ngwee {
  let total = 0
  for (const amount of amounts) total += amount
  return ngwee(total)
}

export function formatMoney(amount: Ngwee): string {
  const hasNgwee = amount % NGWEE_PER_KWACHA !== 0

  return `K${toKwacha(amount).toLocaleString("en-ZM", {
    minimumFractionDigits: hasNgwee ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}
