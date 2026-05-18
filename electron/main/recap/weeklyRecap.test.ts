import crypto from 'node:crypto'

import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'

import { getWeeklyRecap } from '../db/repositories/recaps'
import { runMigrations } from '../db/migrate'
import type { SQLiteDatabase } from '../db/sqlite'

import { composeWeeklyRecapSummary, runWeeklyRecapNow } from './weeklyRecap'

function openMemDb(): SQLiteDatabase {
  const raw = new Database(':memory:')
  runMigrations(raw)
  return raw
}

function insertTaskMinimal(
  db: SQLiteDatabase,
  input: Readonly<{ id: string; title: string; startsAt: number; status: string }>,
): void {
  db.prepare(
    `
    INSERT INTO tasks (
      id, title, starts_at, duration_min, status, category, priority,
      work_min, short_break_min, long_break_min, pomodoros_until_long,
      current_pomodoro_index, paused_seconds, repeat_rule, parent_recurring_id,
      dirty, updated_at, reflection_required
    ) VALUES (
      @id, @title, @starts_at, 25, @status, 'Study', 3,
      25, 5, 15, 4, 0, 0, NULL, NULL,
      1, @starts_at, 1
    )
  `,
  ).run({
    id: input.id,
    title: input.title,
    starts_at: input.startsAt,
    status: input.status,
  })
}

function insertSession(
  db: SQLiteDatabase,
  input: Readonly<{
    id: string
    taskId: string
    startedAt: number
    endedAt: number | null
    status: string
  }>,
): void {
  db.prepare(
    `
    INSERT INTO task_sessions (id, task_id, kind, started_at, ended_at, status, notification_sent_at)
    VALUES (@id, @task_id, 'work', @started_at, @ended_at, @status, NULL)
  `,
  ).run({
    id: input.id,
    task_id: input.taskId,
    started_at: input.startedAt,
    ended_at: input.endedAt,
    status: input.status,
  })
}

describe('composeWeeklyRecapSummary', (): void => {
  it('aggregates sessions, categories, and reflections for the trailing week', (): void => {
    const db = openMemDb()
    const anchor = Date.UTC(2026, 4, 18, 18, 0, 0)
    const windowStart = anchor - 7 * 86400000

    const t1 = crypto.randomUUID()
    const t2 = crypto.randomUUID()
    insertTaskMinimal(db, { id: t1, title: 'Deep work', startsAt: windowStart + 3600_000, status: 'completed' })
    insertTaskMinimal(db, { id: t2, title: 'Admin', startsAt: windowStart + 7200_000, status: 'completed' })

    const s1 = crypto.randomUUID()
    const s2 = crypto.randomUUID()
    const s3 = crypto.randomUUID()
    const s4 = crypto.randomUUID()
    insertSession(db, {
      id: s1,
      taskId: t1,
      startedAt: windowStart + 10_000,
      endedAt: windowStart + 20_000,
      status: 'completed',
    })
    insertSession(db, {
      id: s2,
      taskId: t1,
      startedAt: windowStart + 50_000,
      endedAt: windowStart + 60_000,
      status: 'completed',
    })
    insertSession(db, {
      id: s3,
      taskId: t2,
      startedAt: windowStart + 90_000,
      endedAt: windowStart + 100_000,
      status: 'skipped',
    })
    insertSession(db, {
      id: s4,
      taskId: t2,
      startedAt: windowStart + 120_000,
      endedAt: null,
      status: 'in_progress',
    })

    db.prepare(
      `
      INSERT INTO reflections (id, session_id, task_id, body, status, created_at)
      VALUES (@id, @session_id, @task_id, @body, 'submitted', @created_at)
    `,
    ).run({
      id: crypto.randomUUID(),
      session_id: s1,
      task_id: t1,
      body: 'one two three',
      created_at: windowStart + 15_000,
    })

    const summary = composeWeeklyRecapSummary(db, anchor)
    expect(summary.sessionsTotal).toBe(4)
    expect(summary.sessionsCompleted).toBe(2)
    expect(summary.completionRatePct).toBe(50)
    expect(summary.topCategory).toBe('Study')
    expect(summary.reflectionWordCount).toBe(3)
    expect(summary.reflections.length).toBeGreaterThanOrEqual(1)

    runWeeklyRecapNow(() => db, anchor)
    const stored = getWeeklyRecap(db, summary.weekKey)
    expect(stored).not.toBeNull()
    if (stored !== null) {
      expect(stored.completionRatePct).toBe(50)
      expect(stored.sessionsTotal).toBe(4)
    }
  })
})
