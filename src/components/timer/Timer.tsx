import type { ReactElement } from 'react'

import type { PomodoroTimerStateDTO } from '@shared/api'

import { TimerAnnouncer } from '@/hooks/timerAnnouncer'

type TimerRootProps = {
  state: PomodoroTimerStateDTO | undefined
  pending: boolean
  error: unknown
  taskTitles?: ReadonlyMap<string, string>
}

function resolveTitle(taskId: string | undefined, map: ReadonlyMap<string, string> | undefined): string {
  if (taskId === undefined || map === undefined) return ''
  return map.get(taskId) ?? ''
}

function IdleStage(props: { nextAt: number | null }): ReactElement {
  const hint =
    props.nextAt === null ? 'No upcoming sessions' : `Next starts at ${new Date(props.nextAt).toLocaleString()}`
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="text-xs uppercase tracking-widest text-zinc-400">idle</div>
      <div className="rounded-full border border-dashed border-zinc-700 px-10 py-14 text-xl text-zinc-300">
        {hint}
      </div>
    </div>
  )
}

function ActiveStage(props: {
  state: PomodoroTimerStateDTO & { variant: 'running' }
  taskTitle: string
}): ReactElement {
  const label = props.state.phaseRemainingMsApprox === null ? 'tracking' : 'running'
  const secs = props.state.phaseRemainingMsApprox ?? 0
  const mins = Math.floor(secs / 60000)
  const s = Math.floor((secs % 60000) / 1000)
    .toString()
    .padStart(2, '0')
  return (
    <div className="relative flex flex-col items-center gap-4">
      <TimerAnnouncer
        activeTaskTitle={props.taskTitle}
        phaseRemainingMsApprox={props.state.phaseRemainingMsApprox}
        variant="running"
      />
      <div className="text-xs uppercase tracking-widest text-indigo-200">{label}</div>
      <div
        aria-hidden
        className="font-mono text-7xl tabular-nums text-indigo-100 motion-reduce:transition-none"
      >
        <span>{String(mins)}</span>
        <span className="mx-1 motion-safe:animate-pulse motion-reduce:animate-none motion-reduce:opacity-80">
          :
        </span>
        <span>{s}</span>
      </div>
      <TimerControls variant="running" />
    </div>
  )
}

function PausedStage(): ReactElement {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs uppercase tracking-widest text-zinc-400">paused</div>
      <div className="font-mono text-6xl tabular-nums text-zinc-200">paused</div>
      <TimerControls variant="paused" />
    </div>
  )
}

function TimerControls(props: { variant: 'running' | 'paused' }): ReactElement {
  const paused = props.variant === 'paused'
  const baseBtn =
    'min-h-11 min-w-11 rounded-md px-3 py-2 text-sm focus-ring disabled:opacity-40 bg-zinc-800 text-zinc-50'
  const primaryBtn = 'min-h-11 min-w-11 rounded-md bg-indigo-600 px-3 py-2 text-sm text-white focus-ring'
  const stopBtn =
    'min-h-11 min-w-11 rounded-md border border-rose-500/70 px-3 py-2 text-sm text-rose-300 focus-ring'
  return (
    <div className="flex gap-3">
      <button
        type="button"
        disabled={paused}
        onClick={() => {
          void window.api.session.pauseTimer()
        }}
        className={baseBtn}
      >
        Pause
      </button>
      <button
        type="button"
        disabled={!paused}
        onClick={() => {
          void window.api.session.resumeTimer()
        }}
        className={baseBtn}
      >
        Resume
      </button>
      <button
        type="button"
        className={primaryBtn}
        onClick={() => {
          void window.api.session.skipPhase()
        }}
      >
        Skip
      </button>
      <button
        type="button"
        className={stopBtn}
        onClick={() => {
          void window.api.session.stopSession()
        }}
      >
        Stop
      </button>
    </div>
  )
}

function TimerRoot(props: TimerRootProps): ReactElement {
  if (props.pending) {
    return (
      <div className="text-zinc-500" aria-busy="true">
        syncing timer surface
      </div>
    )
  }
  if (props.error !== null && props.error !== undefined) {
    return <div className="text-rose-300">timer unavailable</div>
  }
  if (props.state === undefined) return <IdleStage nextAt={null} />

  const stage = (): ReactElement => {
    const s = props.state
    if (!s) return <IdleStage nextAt={null} />
    if (s.variant === 'idle') return <IdleStage nextAt={s.nextStartsAtMs} />
    if (s.variant === 'paused') return <PausedStage />
    return (
      <ActiveStage
        state={s}
        taskTitle={resolveTitle(s.taskId, props.taskTitles)}
      />
    )
  }

  return <div className="w-full max-w-xl">{stage()}</div>
}

export function TimerEmpty(props: { nextStartsAtMs: number | null }): ReactElement {
  return <IdleStage nextAt={props.nextStartsAtMs} />
}

export function TimerActive(props: {
  state: PomodoroTimerStateDTO & { variant: 'running' }
}): ReactElement {
  return <ActiveStage state={props.state} taskTitle="" />
}

export function TimerPaused(_props: {
  state: PomodoroTimerStateDTO & { variant: 'paused' }
}): ReactElement {
  return <PausedStage />
}

export const Timer = {
  Root: TimerRoot,
  Empty: TimerEmpty,
  Active: TimerActive,
  Paused: TimerPaused,
}
