import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'

import { runMigrations } from '../migrate'
import type { SQLiteDatabase } from '../sqlite'
import { insertPresence, presenceMaxGapMs } from './presence'
import { insertReflection } from './reflections'
import { insertSession, updateSession } from './sessions'
import {
  ensureDefaultSettings,
  getStableDeviceId,
  updateSettingsBlob,
} from './settings'
import { upsertWeeklyRecap, listWeeklyRecaps } from './recaps'
import {
  countUnresolvedConflicts,
  insertUnresolvedConflict,
  listUnresolvedConflicts,
  loadConflict,
  markConflictResolved,
} from './syncConflicts'
import { getSyncStateNumeric, setSyncState } from './syncState'
import { getTask, upsertTask } from './tasks'

function open(): SQLiteDatabase {
  const db = new Database(':memory:')
  runMigrations(db)
  return db
}

describe('tasks repository', () => {
  it('round-trips a task and survives apostrophes in titles', () => {
    const db = open()
    const dto = upsertTask(db, {
      id: 'a1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      title: "Sam's book — O'Brien",
      startsAt: 1000,
      durationMin: 25,
      category: undefined,
      priority: 3,
      repeatRule: null,
    })
    const read = getTask(db, dto.id)
    expect(read?.title).toContain("O'Brien")
  })

  it('updates dirty flag when repository marks changes', () => {
    const db = open()
    const t = upsertTask(db, {
      title: 'Mutable',
      startsAt: 1,
      durationMin: 5,
      category: undefined,
      priority: 2,
      repeatRule: null,
    })
    expect(t.dirty).toBe(true)
  })
})

describe('sessions repository', () => {
  it('inserts a session with parameterized task id and updates end state', () => {
    const db = open()
    const task = upsertTask(db, {
      title: 'S',
      startsAt: 1,
      durationMin: 10,
      category: undefined,
      priority: 3,
      repeatRule: null,
    })
    const sess = insertSession(db, {
      taskId: task.id,
      kind: 'work',
      startedAt: 10,
      endedAt: null,
      status: 'in_progress',
      notificationSentAt: null,
    })
    updateSession(db, sess.id, { endedAt: 99, status: 'completed' })
    const row = db.prepare(`SELECT ended_at, status FROM task_sessions WHERE id = ?`).get(sess.id) as {
      ended_at: number
      status: string
    }
    expect(row.ended_at).toBe(99)
    expect(row.status).toBe('completed')
  })
})

describe('reflections repository', () => {
  it('inserts a reflection row linked to a session', () => {
    const db = open()
    const task = upsertTask(db, {
      title: 'R',
      startsAt: 1,
      durationMin: 10,
      category: undefined,
      priority: 3,
      repeatRule: null,
    })
    const sess = insertSession(db, {
      taskId: task.id,
      kind: 'work',
      startedAt: 2,
      endedAt: 3,
      status: 'completed',
      notificationSentAt: null,
    })
    const r = insertReflection(db, {
      sessionId: sess.id,
      taskId: task.id,
      body: 'ok',
      status: 'submitted',
    })
    expect(r.sessionId).toBe(sess.id)
  })
})

describe('presence repository', () => {
  it('stores idle samples for sliding-window queries', () => {
    const db = open()
    insertPresence(db, 1000, 30)
    expect(presenceMaxGapMs(db, 1000, 2000)).toBeGreaterThan(0)
  })
})

describe('settings repository', () => {
  it('materializes defaults and stable device id', () => {
    const db = open()
    const s = ensureDefaultSettings(db)
    expect(s.schemaVersion).toBeGreaterThanOrEqual(1)
    const id = getStableDeviceId(db)
    expect(id.length).toBeGreaterThan(10)
    expect(getStableDeviceId(db)).toBe(id)
  })

  it('merges partial settings patches', () => {
    const db = open()
    const next = updateSettingsBlob(db, { theme: 'dark', onboardingCompleted: true })
    expect(next.theme).toBe('dark')
  })
})

describe('recaps repository', () => {
  it('stores recap summaries keyed by week', () => {
    const db = open()
    upsertWeeklyRecap(
      db,
      '2026-W01',
      {
        weekKey: '2026-W01',
        weekStartMs: 1,
        weekEndMs: 2,
        completionRatePct: 0.5,
        sessionsCompleted: 1,
        sessionsTotal: 2,
        topCategory: null,
        worstDayLabel: null,
        reflectionWordCount: 0,
        dailyRates: [],
        reflections: [],
      },
      1000,
    )
    const list = listWeeklyRecaps(db, 10)
    expect(list.some((r) => r.weekKey === '2026-W01')).toBe(true)
  })
})

describe('sync state + conflicts', () => {
  it('persists sync_state key/value pairs', () => {
    const db = open()
    setSyncState(db, 'last_synced_at', '42')
    expect(getSyncStateNumeric(db, 'last_synced_at', 0)).toBe(42)
  })

  it('records conflicts and resolves them', () => {
    const db = open()
    const cid = insertUnresolvedConflict(db, {
      tableName: 'tasks',
      rowId: 'r1',
      localRow: { title: "Local's" },
      remoteRow: { title: 'Remote' },
    })
    expect(countUnresolvedConflicts(db)).toBe(1)
    const rows = listUnresolvedConflicts(db)
    expect(rows.some((c) => c.id === cid)).toBe(true)
    markConflictResolved(db, cid, '{"ok":true}')
    expect(countUnresolvedConflicts(db)).toBe(0)
    const persisted = loadConflict(db, cid)
    expect(persisted?.resolution).toContain('ok')
  })
})
