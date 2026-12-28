import Link from "next/link"
import { notFound } from "next/navigation"

import { EmptyState } from "@/components/dashboard/primitives"
import { NewTopicForm } from "@/components/forum/forum-forms"
import { ForumPage, Pages, readPage, SignInToPost } from "@/components/forum/forum-page"
import { getBoard } from "@/lib/domain/boards"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { listTopics } from "@/lib/server/forum-service"

export default async function BoardPage({ params, searchParams }: PageProps<"/forum/[board]">) {
  const board = getBoard((await params).board)
  if (!board) notFound()

  const session = await getCurrentSessionUser()
  const page = readPage((await searchParams).page)
  const { topics, pages } = listTopics(board.id, page)

  return (
    <ForumPage session={session} title={board.label} hint={board.hint} back={{ href: "/forum", label: "All boards" }}>
      {topics.length === 0 ? (
        <EmptyState title="No topics yet">Be the first to ask or share something here.</EmptyState>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {topics.map((topic) => (
            <li key={topic.id}>
              <Link
                href={`/forum/topic/${topic.id}`}
                className="flex items-center justify-between gap-6 px-5 py-4 outline-none hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="min-w-0">
                  <span className="font-medium break-words">{topic.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">by {topic.authorName}</span>
                </span>
                <span className="shrink-0 text-right text-sm text-muted-foreground tabular-nums">
                  {topic.replies} {topic.replies === 1 ? "reply" : "replies"}
                  <span className="block">{topic.lastPost}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pages page={page} pages={pages} href={`/forum/${board.id}`} />
      {session ? <NewTopicForm boardId={board.id} /> : <SignInToPost />}
    </ForumPage>
  )
}
