import crypto from 'node:crypto'

import type { SQLiteDatabase } from '../sqlite'

import type { SessionKind, SessionStatus } from '../../../shared/domain/enums'

import { getStableDeviceId } from './settings'

export type SessionRow = {
  id: string
  task_id: string
  kind: SessionKind
  started_at: number
  ended_at: number | null
  status: SessionStatus
  notification_sent_at: number | null
  device_id: string | null
  dirty: number
  updated_at: number | null
}

export type TaskSessionDTO = {
  id: string
  taskId: string
  kind: SessionKind
  startedAt: number
  endedAt: number | null
  status: SessionStatus
  notificationSentAt: number | null
}

function rowToDto(row: SessionRow): TaskSessionDTO {
  return {
    id: row.id,
    taskId: row.task_id,
    kind: row.kind,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    status: row.status,
    notificationSentAt: row.notification_sent_at,
  }
}

export function insertSession(
  db: SQLiteDatabase,
  input: Omit<TaskSessionDTO, 'id'> & { id?: string },
): TaskSessionDTO {
  const id = input.id ?? crypto.randomUUID()
  const now = Date.now()
  const authoring = getStableDeviceId(db)

  db.prepare(
    `
    INSERT INTO task_sessions (
      id, task_id, kind, started_at, ended_at, status, notification_sent_at,
      device_id, dirty, updated_at
    ) VALUES (
      @id, @task_id, @kind, @started_at, @ended_at, @status, @notification_sent_at,
      @device_id, 1, @updated_at
    )
    `,
  ).run({
    id,
    task_id: input.taskId,
    kind: input.kind,
    started_at: input.startedAt,
    ended_at: input.endedAt,
    status: input.status,
    notification_sent_at: input.notificationSentAt,
    device_id: authoring,
    updated_at: now,
  })

  const row = db.prepare(`SELECT * FROM task_sessions WHERE id = ?`).get(id) as SessionRow
  return rowToDto(row)
}

export function updateSession(
  db: SQLiteDatabase,
  sessionId: string,
  patch: Partial<Pick<TaskSessionDTO, 'endedAt' | 'status' | 'notificationSentAt'>> & {
    dirty?: boolean
  },
): void {
  const sets: string[] = []
  const vals: Record<string, string | number | null> = { id: sessionId }

  if (patch.endedAt !== undefined) {
    sets.push('ended_at = @ended_at')
    vals['ended_at'] = patch.endedAt
  }
  if (patch.status !== undefined) {
    sets.push('status = @status')
    vals['status'] = patch.status
  }
  if (patch.notificationSentAt !== undefined) {
    sets.push('notification_sent_at = @notification_sent_at')
    vals['notification_sent_at'] = patch.notificationSentAt
  }
  if (patch.dirty !== undefined) {
    sets.push('dirty = @dirty')
    vals['dirty'] = patch.dirty ? 1 : 0
  }

  if (sets.length === 0) return

  if (patch.dirty === undefined) {
    sets.unshift('dirty = 1')
  }
  vals['updated_at'] = Date.now()
  sets.push('updated_at = @updated_at')

  db.prepare(
    `
    UPDATE task_sessions SET ${sets.join(', ')}
    WHERE id = @id
  `,
  ).run(vals)
}

export function getActiveInProgressSessions(db: SQLiteDatabase): TaskSessionDTO[] {
  const rows = db
    .prepare(
      `
      SELECT *
      FROM task_sessions
      WHERE status = 'in_progress' AND ended_at IS NULL
      ORDER BY started_at DESC
      `,
    )
    .all() as SessionRow[]
  return rows.map(rowToDto)
}

export function getSession(db: SQLiteDatabase, id: string): TaskSessionDTO | null {
  const row = db.prepare(`SELECT * FROM task_sessions WHERE id = ?`).get(id) as SessionRow | undefined
  return row ? rowToDto(row) : null
}

export function deleteSession(db: SQLiteDatabase, id: string): void {
  db.prepare(`DELETE FROM task_sessions WHERE id = ?`).run(id)
}
