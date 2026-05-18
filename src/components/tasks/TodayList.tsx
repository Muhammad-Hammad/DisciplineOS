import type { ReactElement } from 'react'

import type { TaskDTO } from '@shared/schemas/task.schema'

export default function TodayList(props: {
  tasks: TaskDTO[] | undefined
  isPending: boolean
  error: unknown
}): ReactElement {
  if (props.isPending) return <div className="text-sm text-zinc-500">Loading today…</div>
  if (props.error) return <div className="text-sm text-rose-300">Could not load tasks</div>
  if (props.tasks === undefined || props.tasks.length === 0) {
    return <div className="text-sm text-zinc-500">No sessions scheduled today.</div>
  }

  const rows = props.tasks.map((t) => (
    <li
      key={t.id}
      className="rounded-md border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-sm"
    >
      <div className="font-medium text-zinc-100">{t.title}</div>
      <div className="text-xs text-zinc-500">
        {new Date(t.startsAt).toLocaleTimeString()} • {t.status}
      </div>
    </li>
  ))

  return (
    <div>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-400">
        Today
      </h2>
      <ul className="flex flex-col gap-2">{rows}</ul>
    </div>
  )
}
