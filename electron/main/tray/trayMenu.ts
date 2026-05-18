import { Menu, shell } from 'electron'

import { listUpcomingDue } from '../db/repositories/tasks'
import type { SQLiteDatabase } from '../db/sqlite'
import type { Scheduler } from '../scheduler/scheduler'

export function buildTrayMenu(deps: {
  getDb: () => SQLiteDatabase
  scheduler: Scheduler
  revealWindow: () => void
  quit: () => void
}): Electron.Menu {
  const upcomingSorted = [...listUpcomingDue(deps.getDb(), Number.MAX_SAFE_INTEGER)]
    .filter((t) => t.status === 'upcoming')
    .sort((a, b) => a.startsAt - b.startsAt)

  let label = 'No upcoming tasks'
  if (upcomingSorted.length > 0) {
    label = `Next: ${upcomingSorted[0].title} @ ${new Date(
      upcomingSorted[0].startsAt,
    ).toLocaleTimeString()}`
  }

  const snap = deps.scheduler.snapshotTimer()
  const running = snap.variant === 'running'
  const paused = snap.variant === 'paused'

  return Menu.buildFromTemplate([
    { label, enabled: false },
    { type: 'separator' },
    { label: 'Show', click: deps.revealWindow },
    {
      label: paused ? 'Resume' : 'Pause',
      enabled: running || paused,
      click: () =>
        paused ? deps.scheduler.resumeTimer() : deps.scheduler.pauseTimer(),
    },
    {
      label: 'Skip phase',
      enabled: running || paused,
      click: () => deps.scheduler.skipPhase(),
    },
    { type: 'separator' },
    {
      label: 'Open project',
      click: () => void shell.openExternal('https://github.com/'),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: deps.quit,
    },
  ])
}
