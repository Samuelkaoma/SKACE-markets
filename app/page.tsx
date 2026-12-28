import { LandingPage } from "@/components/landing-page"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { getHomeOverview } from "@/lib/server/dashboard-service"

// Without this a build would run the page, and open the real database to do it.
export const dynamic = "force-dynamic"

export default async function Home() {
  const session = await getCurrentSessionUser()
  return <LandingPage overview={getHomeOverview()} session={session} />
}
