import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runMigrations } from '../db/migrate'
import type { SQLiteDatabase } from '../db/sqlite'

import { materializeRecurring } from './recurring'

function openMemDb(): SQLiteDatabase {
  const raw = new Database(':memory:')
  runMigrations(raw)
  return raw
}

function insertTemplate(
  db: SQLiteDatabase,
  input: { id: string; startsAt: number; repeatRule: string },
): void {
  db.prepare(
    `
    INSERT INTO tasks (
      id, title, starts_at, duration_min, status, category, priority,
      work_min, short_break_min, long_break_min, pomodoros_until_long,
      current_pomodoro_index, paused_seconds, repeat_rule, parent_recurring_id,
      dirty, updated_at, reflection_required
    ) VALUES (
      @id, @title, @starts_at, 25, 'upcoming', NULL, 3,
      25, 5, 15, 4, 0, 0, @repeat_rule, NULL,
      1, @updated_at, 1
    )
  `,
  ).run({
    id: input.id,
    title: 'Recurring fixture',
    starts_at: input.startsAt,
    repeat_rule: input.repeatRule,
    updated_at: input.startsAt,
  })
}

function countChildren(db: SQLiteDatabase, parentId: string): number {
  const raw = db
    .prepare(`SELECT COUNT(*) AS c FROM tasks WHERE parent_recurring_id = ?`)
    .get(parentId) as { c: number } | undefined
  return raw?.c ?? 0
}

describe('materializeRecurring', (): void => {
  afterEach((): void => {
    vi.restoreAllMocks()
  })

  it('materializes COUNT-limited daily series and is idempotent', (): void => {
    const anchor = Date.UTC(2026, 4, 18, 10, 0, 0)
    vi.spyOn(Date, 'now').mockReturnValue(anchor)

    const db = openMemDb()
    const templateId = '10000000-0000-4000-8000-000000000001'
    insertTemplate(db, {
      id: templateId,
      startsAt: anchor,
      repeatRule: 'FREQ=DAILY;COUNT=10',
    })

    const first = materializeRecurring({ db, horizonMs: 30 * 24 * 60 * 60 * 1000 })
    expect(first).toBe(10)
    expect(countChildren(db, templateId)).toBe(10)

    const second = materializeRecurring({ db, horizonMs: 30 * 24 * 60 * 60 * 1000 })
    expect(second).toBe(0)
    expect(countChildren(db, templateId)).toBe(10)
  })

  it('respects horizon for unbounded schedules', (): void => {
    const anchor = Date.UTC(2026, 4, 18, 10, 0, 0)
    vi.spyOn(Date, 'now').mockReturnValue(anchor)

    const db = openMemDb()
    const templateId = '20000000-0000-4000-8000-000000000002'
    insertTemplate(db, {
      id: templateId,
      startsAt: anchor,
      repeatRule: 'FREQ=DAILY',
    })

    const horizonMs = 2 * 86400000
    materializeRecurring({ db, horizonMs })
    const n = countChildren(db, templateId)
    expect(n).toBeGreaterThanOrEqual(1)
    expect(n).toBeLessThanOrEqual(3)
  })
})
