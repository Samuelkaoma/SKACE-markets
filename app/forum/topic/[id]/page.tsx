import { notFound } from "next/navigation"

import { RiskNotice, TrustPill } from "@/components/dashboard/primitives"
import { QuoteButton, ReplyForm, ThanksButton } from "@/components/forum/forum-forms"
import { ForumPage, Pages, readPage, SignInToPost } from "@/components/forum/forum-page"
import { ReportButton } from "@/components/report-button"
import { getBoard } from "@/lib/domain/boards"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { getTopic, type ForumPost } from "@/lib/server/forum-service"
import { cn } from "@/lib/utils"

const ROLE = { freelancer: "Worker", employer: "Employer", admin: "Admin" }

/** Plain text only. Lines that start with "> " are shown as a quote. */
function PostBody({ body }: { body: string }) {
  const blocks: { quote: boolean; lines: string[] }[] = []
  for (const line of body.split("\n")) {
    const quote = line.startsWith("> ")
    const text = quote ? line.slice(2) : line
    const last = blocks.at(-1)
    if (last?.quote === quote) last.lines.push(text)
    else blocks.push({ quote, lines: [text] })
  }

  return blocks.map((block, index) => (
    <p
      key={index}
      className={cn(
        "break-words whitespace-pre-line",
        block.quote && "mb-3 border-l-2 pl-3 text-sm text-muted-foreground",
      )}
    >
      {block.lines.join("\n").trim()}
    </p>
  ))
}

function Post({ post, signedIn }: { post: ForumPost; signedIn: boolean }) {
  const { author } = post

  return (
    <li className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-[9rem_1fr] sm:gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:flex-col sm:items-start">
        <p className="font-semibold break-words">{author.name}</p>
        {author.role === "freelancer" ? <TrustPill score={author.trustScore} jobsDone={author.jobsDone} /> : <span>{ROLE[author.role]}</span>}
        <p className="text-muted-foreground tabular-nums">
          {author.posts} {author.posts === 1 ? "post" : "posts"}, since {author.joined}
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        {post.body === null ? (
          <p className="text-muted-foreground">An admin removed this post.</p>
        ) : (
          <>
            <RiskNotice check={post.scamCheck} />
            <div>
              <PostBody body={post.body} />
            </div>
            <footer className="mt-auto flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
              <span className="mr-auto tabular-nums">
                {post.posted}
                {post.thanks > 0 && `, thanked by ${post.thanks}`}
              </span>
              {signedIn && <QuoteButton author={author.name} body={post.body} />}
              {signedIn && !post.yours && (
                <>
                  <ThanksButton postId={post.id} thanked={post.thankedByYou} />
                  <ReportButton kind="post" id={post.id} what="this post" />
                </>
              )}
            </footer>
          </>
        )}
      </div>
    </li>
  )
}

export default async function TopicPage({ params, searchParams }: PageProps<"/forum/topic/[id]">) {
  const session = await getCurrentSessionUser()
  const page = readPage((await searchParams).page)
  const topic = getTopic((await params).id, page, session?.id ?? null)
  const board = topic && getBoard(topic.boardId)
  if (!topic || !board) notFound()

  return (
    <ForumPage session={session} title={topic.title} back={{ href: `/forum/${board.id}`, label: board.label }}>
      <ol className="grid gap-4">
        {topic.posts.map((post) => (
          <Post key={post.id} post={post} signedIn={session !== null} />
        ))}
      </ol>
      <Pages page={page} pages={topic.pages} href={`/forum/topic/${topic.id}`} />
      {session ? <ReplyForm topicId={topic.id} /> : <SignInToPost />}
    </ForumPage>
  )
}
