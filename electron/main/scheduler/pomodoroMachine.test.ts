import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { runMigrations } from '../db/migrate'
import type { SQLiteDatabase } from '../db/sqlite'
import { notifyIfSupported } from '../notifications/notify'
import { getTask, upsertTask } from '../db/repositories/tasks'

import { buildWorkPlan, millisecondsFromMinutes } from './pomodoroMachine'
import { Scheduler } from './scheduler'

vi.mock('../notifications/notify', () => ({
  notifyIfSupported: vi.fn((_opts: unknown, onActivate: () => void) => {
    onActivate()
  }),
}))

vi.mock('../context', () => ({
  broadcastRenderer: vi.fn(),
}))

vi.mock('electron', () => ({
  powerMonitor: { on: vi.fn() },
  Notification: class MockNotification {
    static isSupported(): boolean {
      return true
    }

    on(): this {
      return this
    }

    show(): void {
      void 0
    }
  },
}))

function memDb(): SQLiteDatabase {
  const db = new Database(':memory:')
  runMigrations(db)
  return db
}

describe('buildWorkPlan / millisecondsFromMinutes', () => {
  it('chunks total duration into alternating work and short breaks', () => {
    const plan = buildWorkPlan(60, 25, 5)
    expect(plan.map((s) => `${s.phase}:${String(s.durationMinutes)}`)).toEqual([
      'work:25',
      'shortBreak:5',
      'work:25',
      'shortBreak:5',
      'work:10',
    ])
  })

  it('handles single slice when duration equals work chunk', () => {
    expect(buildWorkPlan(25, 25, 5)).toEqual([{ phase: 'work', durationMinutes: 25 }])
  })

  it('converts minutes to milliseconds', () => {
    expect(millisecondsFromMinutes(1)).toBe(60_000)
    expect(millisecondsFromMinutes(0)).toBe(0)
  })
})

describe('Scheduler pomodoro phases', () => {
  let db: SQLiteDatabase
  let sched: Scheduler
  const t0 = 1_700_000_000_000

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(t0)
    db = memDb()
    sched = new Scheduler({ getDb: () => db })
  })

  afterEach(() => {
    sched.dispose()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  function seedTask(): ReturnType<typeof upsertTask> {
    return upsertTask(db, {
      title: 'Phase walk',
      startsAt: t0,
      durationMin: 10,
      workMin: 5,
      shortBreakMin: 2,
      longBreakMin: 15,
      priority: 3,
      category: undefined,
      repeatRule: null,
      pomodorosUntilLong: 4,
    })
  }

  /** Advance in 5s steps so maybeDriftReconcile never sees a >90s jump versus lastWall. */
  function advanceTo(scheduler: Scheduler, targetMs: number): void {
    while (Date.now() < targetMs) {
      const next = Math.min(Date.now() + scheduler.tickMs, targetMs)
      vi.setSystemTime(next)
      scheduler.tick()
    }
  }

  it('steps work → shortBreak → final work, then hands off to reflection when the plan completes', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    expect(sched.activeSession?.kind).toBe('work')
    advanceTo(sched, sched.phaseEndsWallMs + 1)
    expect(sched.activeSession?.kind).toBe('shortBreak')
    advanceTo(sched, sched.phaseEndsWallMs + 1)
    expect(sched.activeSession?.kind).toBe('work')
    advanceTo(sched, sched.phaseEndsWallMs + 1)
    expect(sched.activeSession).toBeNull()
    const snap = sched.snapshotTimer()
    expect(snap.variant).toBe('idle')
    expect(snap.meta.tooltip).toContain('reflection')
  })

  it('skipPhase jumps segments without waiting wall clock', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    expect(sched.activeSession?.kind).toBe('work')
    sched.skipPhase()
    expect(sched.activeSession?.kind).toBe('shortBreak')
    sched.skipPhase()
    expect(sched.activeSession?.kind).toBe('work')
  })

  it('pause/resume lengthens phase end by the paused wall skew', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    const endBefore = sched.phaseEndsWallMs
    sched.pauseTimer()
    vi.setSystemTime(t0 + 30_000)
    sched.resumeTimer()
    expect(sched.phaseEndsWallMs).toBe(endBefore + 30_000)
  })

  it('fires completion notifier when final work completes', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    sched.skipPhase()
    sched.skipPhase()
    const finalWorkEnd = t0 + millisecondsFromMinutes(5) + 1
    advanceTo(sched, finalWorkEnd + 1)
    expect(
      vi.mocked(notifyIfSupported).mock.calls.some((c) =>
        String((c[0] as { title?: string }).title).toLowerCase().includes('complete'),
      ),
    ).toBe(true)
  })

  it('snapshotTimer exposes nextStartsAtMs when idle but upcoming work exists', () => {
    upsertTask(db, {
      title: 'Soon',
      startsAt: t0 + millisecondsFromMinutes(30),
      durationMin: 10,
      workMin: 5,
      shortBreakMin: 1,
      longBreakMin: 15,
      priority: 3,
      category: undefined,
      repeatRule: null,
      pomodorosUntilLong: 4,
    })
    const snap = sched.snapshotTimer()
    expect(snap.variant).toBe('idle')
    if (snap.variant === 'idle' && 'nextStartsAtMs' in snap) {
      expect(snap.nextStartsAtMs).not.toBeNull()
    }
  })

  it('stopSession resets an in-flight pomodoro', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    sched.stopSession()
    expect(sched.activeTask).toBeNull()
    expect(getTask(db, task.id)?.status).toBe('upcoming')
  })

  it('onSystemResume runs missed-classifier SQL for the suspend window', () => {
    const id = 'f1a0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a99'
    const susEnd = t0 + 120_000
    upsertTask(db, {
      id,
      title: 'Suspended slice',
      startsAt: t0 + 1_500,
      durationMin: 1,
      category: undefined,
      priority: 3,
      repeatRule: null,
    })
    sched.onSystemSuspend()
    sched.onSystemResume(susEnd + 500)
    expect(getTask(db, id)?.status).toBe('missed-absent')
  })

  it('submitReflection marks the task completed when the session matches the open window', () => {
    const task = seedTask()
    sched.beginTaskFromDue(task, t0)
    sched.skipPhase()
    sched.skipPhase()
    advanceTo(sched, sched.phaseEndsWallMs + 1)
    const row = db
      .prepare(
        `SELECT id FROM task_sessions WHERE task_id = ? AND kind = 'work' ORDER BY started_at DESC LIMIT 1`,
      )
      .get(task.id) as { id: string }
    sched.submitReflection({ sessionId: row.id, taskId: task.id, body: 'typed' })
    expect(getTask(db, task.id)?.status).toBe('completed')
  })
})
