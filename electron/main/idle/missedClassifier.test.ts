import Database from 'better-sqlite3'
import { describe, expect, it, vi } from 'vitest'

import { runMigrations } from '../db/migrate'
import type { SQLiteDatabase } from '../db/sqlite'
import { insertPresence, presenceMaxGapMs } from '../db/repositories/presence'
import { findReflectionForSession } from '../db/repositories/reflections'
import { getTask, upsertTask } from '../db/repositories/tasks'

import {
  classifyTasksAcrossSuspendGap,
  markOverdueUpcomingAbsent,
} from './missedClassifier'
import { Scheduler } from '../scheduler/scheduler'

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

function msMin(m: number): number {
  return m * 60_000
}

describe('markOverdueUpcomingAbsent', () => {
  it('moves elapsed upcoming tasks to missed-absent and stamps updated_at', () => {
    const db = memDb()
    const t0 = 1_000_000
    upsertTask(db, {
      id: 'f7c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      title: "O'Brien",
      startsAt: t0 - 120_000,
      durationMin: 1,
      category: undefined,
      priority: 3,
      repeatRule: null,
    })
    expect(getTask(db, 'f7c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01')?.status).toBe('upcoming')
    markOverdueUpcomingAbsent(db, t0)
    const after = getTask(db, 'f7c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01')
    expect(after?.status).toBe('missed-absent')
    expect(after?.updatedAt).toBe(t0)
  })
})

describe('classifyTasksAcrossSuspendGap', () => {
  it('marks tasks whose entire window fell inside a suspend interval as missed-absent', () => {
    const db = memDb()
    const start = 5_000_000
    const end = 6_000_000
    upsertTask(db, {
      id: 'a1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a02',
      title: 'Sleep block',
      startsAt: start + 1000,
      durationMin: 5,
      category: undefined,
      priority: 2,
      repeatRule: null,
    })
    classifyTasksAcrossSuspendGap(db, start, end)
    expect(getTask(db, 'a1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a02')?.status).toBe('missed-absent')
  })
})

describe('presenceMaxGapMs', () => {
  const w0 = 1_000_000

  it('treats empty presence as continuous idle for the full window span', () => {
    const db = memDb()
    expect(presenceMaxGapMs(db, w0, w0 + 400_000)).toBe(400_000)
  })

  it('returns a large gap when idle_seconds cover almost all checkpoints (missed-absent style signal)', () => {
    const db = memDb()
    insertPresence(db, w0 + 30_000, 600)
    insertPresence(db, w0 + 90_000, 600)
    expect(presenceMaxGapMs(db, w0, w0 + 120_000)).toBeGreaterThan(25_000)
  })

  it('keeps gaps small when checkpoints show active engagement', () => {
    const db = memDb()
    insertPresence(db, w0 + 60_000, 0)
    insertPresence(db, w0 + 120_000, 0)
    expect(presenceMaxGapMs(db, w0, w0 + 180_000)).toBeLessThan(90_000)
  })
})

describe('reflection expiry → no-response', () => {
  it('sets task and reflection to no-response after the reflection deadline elapses', async () => {
    vi.useFakeTimers()
    const t0 = 2_000_000_000_000
    vi.setSystemTime(t0)
    const db = memDb()
    const sched = new Scheduler({ getDb: () => db })

    const task = upsertTask(db, {
      title: 'Reflect me',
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
    sched.beginTaskFromDue(task, t0)
    sched.skipPhase()
    sched.skipPhase()
    const endFinalWork = t0 + msMin(5) + 1
    while (Date.now() < endFinalWork) {
      const n = Math.min(Date.now() + sched.tickMs, endFinalWork)
      vi.setSystemTime(n)
      sched.tick()
    }
    await vi.advanceTimersByTimeAsync(300_000)
    await vi.runAllTimersAsync()
    expect(getTask(db, task.id)?.status).toBe('no-response')
    const row = db
      .prepare(
        `SELECT id FROM task_sessions WHERE task_id = ? AND kind = 'work' ORDER BY started_at DESC LIMIT 1`,
      )
      .get(task.id) as { id: string } | undefined
    if (row === undefined) throw new Error('expected final work session')
    const reflection = findReflectionForSession(db, row.id)
    expect(reflection?.status).toBe('no-response')

    sched.dispose()
    vi.useRealTimers()
  })
})
