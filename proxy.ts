import { NextResponse, type NextRequest } from "next/server"

/** Runs before every page and route: refuses changes sent from other sites, and locks down scripts. */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return isFromAnotherSite(request)
      ? NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "This request came from another site." } },
          { status: 403 },
        )
      : NextResponse.next()
  }

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64")
  const development = process.env.NODE_ENV !== "production"
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ")

  const headers = new Headers(request.headers)
  headers.set("x-nonce", nonce)
  headers.set("Content-Security-Policy", policy)

  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Content-Security-Policy", policy)
  return response
}

function isFromAnotherSite(request: NextRequest) {
  if (request.method === "GET" || request.method === "HEAD") return false

  const origin = request.headers.get("origin")
  if (!origin) return request.headers.get("sec-fetch-site") === "cross-site"

  try {
    return new URL(origin).host !== request.headers.get("host")
  } catch {
    return true
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|svg|ico|jpg)$).*)"],
}
