import { useEffect, useMemo, type ReactElement } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { QuickAddFab } from '@/components/tasks/QuickAddDialog'
import { Timer } from '@/components/timer/Timer'
import TodayList from '@/components/tasks/TodayList'
import StatsCard from '@/components/tasks/StatsCard'
import { dispatchOpenQuickAdd } from '@/lib/discipline-events'

export default function DashboardPage(): ReactElement {
  const queryClient = useQueryClient()

  const todayTasks = useQuery({
    queryKey: ['tasks', 'today'],
    queryFn: () => window.api.task.listToday(),
  })

  const summary = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: () => window.api.analytics.summary(),
  })

  const timerState = useQuery({
    queryKey: ['timer', 'state'],
    queryFn: () => window.api.timer.getState(),
  })

  const taskTitles = useMemo(() => {
    const map = new Map<string, string>()
    for (const task of todayTasks.data ?? []) {
      map.set(task.id, task.title)
    }
    return map
  }, [todayTasks.data])

  useEffect(() => {
    const unsubTick = window.api.on.timerTick(() => {
      void queryClient.invalidateQueries({ queryKey: ['timer', 'state'] })
    })
    const unsubStatus = window.api.on.statusChanged(() => {
      void queryClient.invalidateQueries({ queryKey: ['tasks', 'today'] })
      void queryClient.invalidateQueries({ queryKey: ['analytics', 'summary'] })
    })
    const unsubRecover = window.api.on.crashRecoveryPrompt(() => {
      void queryClient.invalidateQueries({ queryKey: ['sessions', 'recover'] })
    })
    return () => {
      unsubTick()
      unsubStatus()
      unsubRecover()
    }
  }, [queryClient])

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-800 px-6 py-3">
        <div className="flex flex-1 items-center gap-6">
          <div className="text-lg font-semibold tracking-tight text-indigo-300">DisciplineOS</div>
          <nav className="flex flex-wrap items-center gap-2 text-sm text-zinc-300">
            <Link to="/" className="focus-ring rounded-sm px-2 py-2 hover:text-white">
              Dashboard
            </Link>
            <Link to="/add" className="focus-ring rounded-sm px-2 py-2 hover:text-white">
              Add
            </Link>
            <Link to="/calendar" className="focus-ring rounded-sm px-2 py-2 hover:text-white">
              Calendar
            </Link>
            <Link to="/analytics" className="focus-ring rounded-sm px-2 py-2 hover:text-white">
              Analytics
            </Link>
            <Link
              to="/settings/$section"
              params={{ section: 'general' }}
              className="focus-ring rounded-sm px-2 py-2 hover:text-white"
            >
              Settings
            </Link>
          </nav>
        </div>
        <StatsCard summary={summary.data} isLoading={summary.isLoading} />
      </header>
      <main className="flex flex-1 gap-6 p-6">
        <aside className="w-72 shrink-0 rounded-lg border border-zinc-800 bg-zinc-900/80 p-3">
          <TodayList tasks={todayTasks.data} isPending={todayTasks.isPending} error={todayTasks.error} />
        </aside>
        <section className="flex flex-1 flex-col items-center justify-start pt-10">
          <Timer.Root
            state={timerState.data}
            error={timerState.error}
            pending={timerState.isPending}
            taskTitles={taskTitles}
          />
        </section>
      </main>
      <QuickAddFab onClick={() => dispatchOpenQuickAdd()} />
    </div>
  )
}
