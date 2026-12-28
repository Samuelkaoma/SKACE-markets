"use client"

import { Star } from "lucide-react"
import { useState } from "react"

import { Stars } from "@/components/dashboard/primitives"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { apiRequest } from "@/lib/client/api"
import type { PublicReview } from "@/lib/server/marketplace-repository"

/** The average rating of a worker or a customer. It opens what people wrote. */
export function RatingButton({ userId, name, rating }: { userId: string; name: string; rating: number }) {
  const [reviews, setReviews] = useState<PublicReview[] | null>(null)
  const [failed, setFailed] = useState(false)

  if (rating === 0) return <span className="text-sm text-muted-foreground">No ratings yet</span>

  const load = async () => {
    setFailed(false)
    try {
      setReviews(await apiRequest<PublicReview[]>(`/api/reviews?${new URLSearchParams({ userId })}`))
    } catch {
      setFailed(true)
    }
  }

  return (
    <Dialog onOpenChange={(open) => open && void load()}>
      <DialogTrigger
        className="inline-flex items-center gap-1 rounded text-sm text-muted-foreground tabular-nums underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${name} is rated ${rating.toFixed(1)} of 5. Read the reviews`}
      >
        <Star className="size-3.5 fill-amber-300 text-amber-300" aria-hidden />
        {rating.toFixed(1)} of 5
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Reviews of {name}</DialogTitle>
          <DialogDescription>From people who finished a paid job together. Nobody can change them.</DialogDescription>
        </DialogHeader>
        {failed ? (
          <p className="text-sm text-amber-300">The reviews could not be loaded. Close this and try again.</p>
        ) : !reviews ? (
          <p className="text-sm text-muted-foreground">Loading reviews.</p>
        ) : reviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">There are no written reviews to show.</p>
        ) : (
          <ul className="divide-y">
            {reviews.map((review) => (
              <li key={review.id} className="py-4 first:pt-0 last:pb-0">
                <Stars rating={review.rating} />
                <p className="mt-2 text-pretty break-words">{review.comment}</p>
                <p className="mt-1 text-sm text-muted-foreground">{review.authorName}, {review.date}</p>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
