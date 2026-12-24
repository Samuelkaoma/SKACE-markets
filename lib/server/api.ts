import { NextResponse } from "next/server"
import { ZodError, type z, type ZodTypeAny } from "zod"

import { DomainError, type DomainErrorKind } from "@/lib/domain/errors"
import { getCurrentSessionUser } from "@/lib/server/auth"
import type { UserRole } from "@/lib/types"

const DOMAIN_STATUS: Record<DomainErrorKind, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rejected: 422,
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

export async function parseBody<TSchema extends ZodTypeAny>(
  request: Request,
  schema: TSchema,
): Promise<z.output<TSchema>> {
  let body: unknown

  try {
    body = await request.json()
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
