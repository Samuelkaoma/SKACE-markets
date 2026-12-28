import { SERVICES } from "@/lib/matching/services"
import { PLACES } from "@/lib/matching/places"
import { ok, withErrorBoundary } from "@/lib/server/api"
import { listDemoAccounts } from "@/lib/server/marketplace-repository"

/** What the phone app needs before anyone signs in. The demo list is empty outside demo mode. */
export async function GET() {
  return withErrorBoundary(() =>
    ok({
      demoAccounts: listDemoAccounts().map(({ id, role, name, company, headline, demoCode }) => ({
        id, role, name, company, headline, demoCode,
      })),
      places: PLACES.map(({ id, label }) => ({ id, label })),
      services: SERVICES.map(({ id, label, online }) => ({ id, label, online })),
    }),
  )
}
