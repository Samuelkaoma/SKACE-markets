import { trustTone } from "@/components/dashboard/primitives"

const SIZE = 120
const STROKE = 8
const RADIUS = (SIZE - STROKE) / 2
const LENGTH = 2 * Math.PI * RADIUS

const COLOR = {
  good: "stroke-good text-good",
  warn: "stroke-warn text-warn",
  bad: "stroke-bad text-bad",
}

export function TrustMeter({ score }: { score: number }) {
  const color = COLOR[trustTone(score)]

  return (
    <div className="relative" style={{ width: SIZE, height: SIZE }} role="img" aria-label={`Trust score ${score} out of 100`}>
      <svg width={SIZE} height={SIZE} className="-rotate-90 fill-none" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeWidth={STROKE} className="stroke-secondary" />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - score / 100)}
          className={`${color} transition-[stroke-dashoffset] duration-250 starting:[stroke-dashoffset:345px]`}
        />
      </svg>
      <span className={`absolute inset-0 grid place-items-center text-3xl font-semibold tabular-nums ${color}`} aria-hidden>
        {score}
      </span>
    </div>
  )
}
