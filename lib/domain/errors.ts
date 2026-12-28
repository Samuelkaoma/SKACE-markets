export type DomainErrorKind = "unauthorized" | "forbidden" | "not_found" | "conflict" | "rejected" | "too_many"

/**
 * A business rule said no. The message is safe to show to the user.
 * Anything else that is thrown is treated as a bug and hidden behind a 500.
 */
export class DomainError extends Error {
  readonly kind: DomainErrorKind

  constructor(kind: DomainErrorKind, message: string) {
    super(message)
    this.name = "DomainError"
    this.kind = kind
  }
}

export function ensure(
  condition: unknown,
  kind: DomainErrorKind,
  message: string,
): asserts condition {
  if (!condition) {
    throw new DomainError(kind, message)
  }
}
