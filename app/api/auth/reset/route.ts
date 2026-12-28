import { NextResponse } from "next/server"

import { ensure } from "@/lib/domain/errors"
import { clearSessionCookie } from "@/lib/server/auth"
import { isDemoMode } from "@/lib/server/demo-mode"
import { resetMarketplaceData } from "@/lib/server/marketplace-repository"
import { requireApiSession, withErrorBoundary } from "@/lib/server/api"

export async function POST() {
  return withErrorBoundary(async () => {
    await requireApiSession("admin")
    ensure(isDemoMode(), "forbidden", "Only a demo can be reset.")
    resetMarketplaceData()
    const response = NextResponse.json({
      success: true,
      data: { reset: true },
    })

    return clearSessionCookie(response)
  })
}
