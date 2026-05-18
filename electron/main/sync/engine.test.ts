import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'

import type { TaskRow } from '../db/repositories/tasks'
import { runMigrations } from '../db/migrate'
import type { SQLiteDatabase } from '../db/sqlite'

import { reconcilePullIntoDb } from './engine'

function openMemDb(): SQLiteDatabase {
  const raw = new Database(':memory:')
  runMigrations(raw)
  return raw
}

function insertTask(
  db: SQLiteDatabase,
  row: {
    id: string
    title: string
    updatedAt: number
    deviceId: string
    dirty: number
  },
): void {
  const now = row.updatedAt
  db.prepare(
    `
    INSERT INTO tasks (
      id, title, starts_at, duration_min, status, category, priority,
      work_min, short_break_min, long_break_min, pomodoros_until_long,
      current_pomodoro_index, paused_seconds, repeat_rule, parent_recurring_id,
      dirty, updated_at, reflection_required, device_id
    ) VALUES (
      @id, @title, @starts_at, 25, 'upcoming', NULL, 3,
      25, 5, 15, 4, 0, 0, NULL, NULL,
      @dirty, @updated_at, 1, @device_id
    )
  `,
  ).run({
    id: row.id,
    title: row.title,
    starts_at: now - 3600_000,
    dirty: row.dirty,
    updated_at: row.updatedAt,
    device_id: row.deviceId,
  })
}

function getTitle(db: SQLiteDatabase, id: string): string {
  const raw = db.prepare(`SELECT title FROM tasks WHERE id = ?`).get(id) as { title: string } | undefined
  return raw?.title ?? ''
}

describe('sync engine pull merge', (): void => {
  it('applies strictly newer remote rows and skips stale remotes', (): void => {
    const db = openMemDb()
    insertTask(db, {
      id: 'a1',
      title: 'local',
      updatedAt: 100,
      deviceId: 'device-b',
      dirty: 0,
    })

    let localRow = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get('a1') as TaskRow
    reconcilePullIntoDb(db, {
      deviceId: 'self',
      since: 0,
      rows: {
        tasks: [{ ...localRow, title: 'stale-remote', updated_at: 80, dirty: 0 }],
        sessions: [],
        reflections: [],
      },
    })
    expect(getTitle(db, 'a1')).toBe('local')

    localRow = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get('a1') as TaskRow
    reconcilePullIntoDb(db, {
      deviceId: 'self',
      since: 0,
      rows: {
        tasks: [{ ...localRow, title: 'fresh-remote', updated_at: 200, dirty: 0 }],
        sessions: [],
        reflections: [],
      },
    })
    expect(getTitle(db, 'a1')).toBe('fresh-remote')
  })

  it('uses lexicographic device_id tie-break when timestamps match', (): void => {
    const db = openMemDb()
    insertTask(db, {
      id: 'a2',
      title: 'local',
      updatedAt: 500,
      deviceId: 'zzz',
      dirty: 0,
    })

    const localRow = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get('a2') as TaskRow
    reconcilePullIntoDb(db, {
      deviceId: 'self',
      since: 0,
      rows: {
        tasks: [{ ...localRow, title: 'remote-win', device_id: 'aaa', dirty: 0 }],
        sessions: [],
        reflections: [],
      },
    })
    expect(getTitle(db, 'a2')).toBe('remote-win')
  })
})
