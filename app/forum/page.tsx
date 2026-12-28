import type { Metadata } from "next"
import Link from "next/link"

import { ForumPage } from "@/components/forum/forum-page"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { listBoards } from "@/lib/server/forum-service"

export const metadata: Metadata = { title: "Forum, SKACE Markets" }

export default async function ForumHome() {
  const session = await getCurrentSessionUser()

  return (
    <ForumPage session={session} title="Forum" hint="Talk to people who do the same work as you.">
      <ul className="divide-y rounded-xl border bg-card">
        {listBoards().map((board) => (
          <li key={board.id}>
            <Link
              href={`/forum/${board.id}`}
              className="flex items-center justify-between gap-6 px-5 py-4 outline-none hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="min-w-0">
                <span className="font-medium">{board.label}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{board.hint}</span>
              </span>
              <span className="shrink-0 text-right text-sm text-muted-foreground tabular-nums">
                {board.topics} {board.topics === 1 ? "topic" : "topics"}
                {board.lastPost && <span className="block">{board.lastPost}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </ForumPage>
  )
}
