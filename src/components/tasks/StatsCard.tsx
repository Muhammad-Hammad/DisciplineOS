import type { ReactElement } from 'react'

import type { TodaySummaryDTO } from '@shared/api'

export default function StatsCard(props: {
  summary: TodaySummaryDTO | undefined
  isLoading: boolean
}): ReactElement | null {
  if (props.isLoading) return <div className="text-sm text-zinc-500">Syncing stats…</div>
  const s = props.summary
  if (s === undefined) return null
  return (
    <div className="flex gap-6 text-sm">
      <div className="text-right">
        <div className="text-[10px] uppercase text-zinc-500">deep work blocks</div>
        <div className="font-mono text-lg text-white">
          {s.completedPomodoros}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10px] uppercase text-zinc-500">minutes</div>
        <div className="font-mono text-lg text-white">
          {s.minutesWorked}
        </div>
      </div>
    </div>
  )
}
