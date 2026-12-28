import { NextResponse } from "next/server"
import { ZodError, type z, type ZodTypeAny } from "zod"

import { DomainError, type DomainErrorKind } from "@/lib/domain/errors"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { limitRate } from "@/lib/server/rate-limit"
import type { UserRole } from "@/lib/types"

const DOMAIN_STATUS: Record<DomainErrorKind, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rejected: 422,
  too_many: 429,
}

export class RouteError extends Error {
  status: number
  code: string
  fieldErrors?: Record<string, string[]>

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status })
}

export async function withErrorBoundary(
  handler: () => Promise<NextResponse> | NextResponse,
) {
  try {
    return await handler()
  } catch (error) {
    return toErrorResponse(error)
  }
}

const MAX_BODY_BYTES = 32 * 1024

/** Stops reading as soon as the limit is passed, whatever length the client claimed. */
async function readBody(request: Request) {
  const chunks: Uint8Array[] = []
  let size = 0

  const reader = request.body?.getReader()

  while (reader) {
    const { done, value: chunk } = await reader.read()
    if (done) break
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      void reader.cancel()
      throw new RouteError(413, "TOO_LARGE", "That is too much text to send at once.")
    }
    chunks.push(chunk)
  }

  return Buffer.concat(chunks).toString("utf8")
}

export async function parseBody<TSchema extends ZodTypeAny>(
  request: Request,
  schema: TSchema,
): Promise<z.output<TSchema>> {
  const text = await readBody(request)
  let body: unknown

  try {
    body = JSON.parse(text)
  } catch {
    throw new RouteError(400, "INVALID_JSON", "The request body is not valid JSON.")
  }

  return schema.parse(body)
}

export function parseQuery<TSchema extends ZodTypeAny>(
  request: Request,
  schema: TSchema,
): z.output<TSchema> {
  const searchParams = new URL(request.url).searchParams
  return schema.parse(Object.fromEntries(searchParams.entries()))
}

export function invariant(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) {
    throw new RouteError(status, code, message)
  }
}

export async function requireApiSession(role?: UserRole) {
  const session = await getCurrentSessionUser()

  if (!session) {
    throw new RouteError(401, "UNAUTHORIZED", "You need to sign in to continue.")
  }

  if (role && session.role !== role) {
    throw new RouteError(403, "FORBIDDEN", "You do not have access to this action.")
  }

  limitRate(`user:${session.id}`, 300, 10)

  return session
}

function toErrorResponse(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { success: false, error: { code: error.kind.toUpperCase(), message: error.message } },
      { status: DOMAIN_STATUS[error.kind] },
    )
  }

  if (error instanceof RouteError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          fieldErrors: error.fieldErrors,
        },
      },
      { status: error.status },
    )
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The request payload is invalid.",
          fieldErrors: error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    )
  }

  console.error(error)

  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong while processing the request.",
      },
    },
    { status: 500 },
  )
}

/**
 * Each proxy adds the address it saw to the end of the list, and a caller can write anything
 * before that. So count back from the end: 1 for one proxy in front of the app, 2 for two.
 */
export function clientAddress(request: Request) {
  const proxies = Math.max(1, Number(process.env.SKACE_PROXIES) || 1)
  const seen = request.headers.get("x-forwarded-for")?.split(",") ?? []
  return seen.at(-proxies)?.trim().slice(0, 64) || "unknown"
}
