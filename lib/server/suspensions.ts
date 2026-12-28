import { getDatabase } from "@/lib/server/database"

export function isSuspended(userId: string) {
  return Boolean(getDatabase().prepare("SELECT 1 FROM suspensions WHERE user_id = ?").get(userId))
}
