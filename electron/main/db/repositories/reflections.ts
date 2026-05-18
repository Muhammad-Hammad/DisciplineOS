import crypto from 'node:crypto'

import type { SQLiteDatabase } from '../sqlite'

import type { ReflectionCaptureStatus } from '../../../shared/domain/enums'
import type { ReflectionDTO } from '../../../shared/schemas/reflection.schema'

import { getStableDeviceId } from './settings'

export type ReflectionRow = {
  id: string
  session_id: string
  task_id: string
  body: string | null
  status: ReflectionCaptureStatus
  created_at: number
  device_id: string | null
  dirty: number
  updated_at: number | null
}

function rowToDto(row: ReflectionRow): ReflectionDTO {
  return {
    id: row.id,
    sessionId: row.session_id,
    taskId: row.task_id,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
  }
}

export function insertReflection(
  db: SQLiteDatabase,
  input: Omit<ReflectionDTO, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): ReflectionDTO {
  const id = input.id ?? crypto.randomUUID()
  const createdAt = input.createdAt ?? Date.now()
  const authoring = getStableDeviceId(db)

  db.prepare(
    `
    INSERT INTO reflections (id, session_id, task_id, body, status, created_at,
      device_id, dirty, updated_at)
    VALUES (@id, @session_id, @task_id, @body, @status, @created_at,
      @device_id, 1, @updated_at)
  `,
  ).run({
    id,
    session_id: input.sessionId,
    task_id: input.taskId,
    body: input.body,
    status: input.status,
    created_at: createdAt,
    device_id: authoring,
    updated_at: createdAt,
  })

  const row = db.prepare(`SELECT * FROM reflections WHERE id = ?`).get(id) as ReflectionRow
  return rowToDto(row)
}

export function findReflectionForSession(db: SQLiteDatabase, sessionId: string): ReflectionDTO | null {
  const row = db
    .prepare(`SELECT * FROM reflections WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(sessionId) as ReflectionRow | undefined

  return row ? rowToDto(row) : null
}

export function listReflectionsPaged(
  db: SQLiteDatabase,
  opts: { afterId: number | null; limit: number; query: string },
): { rows: ReflectionDTO[]; nextCursor: number | null } {
  const whereParts: string[] = []
  const params: Record<string, string | number> = {
    lim: opts.limit + 1,
  }

  if (opts.afterId !== null) {
    whereParts.push('created_at < @after_cursor')
    params['after_cursor'] = opts.afterId
  }

  if (opts.query.trim().length > 0) {
    whereParts.push('(body LIKE @q)')
    params['q'] = `%${opts.query}%`
  }

  const sql = `
    SELECT *
    FROM reflections
    ${whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : ''}
    ORDER BY created_at DESC
    LIMIT @lim
  `

  const rows = db.prepare(sql).all(params) as ReflectionRow[]
  const hasMore = rows.length > opts.limit
  const page = hasMore ? rows.slice(0, opts.limit) : rows
  const rowsMapped = page.map(rowToDto)
  if (!hasMore) return { rows: rowsMapped, nextCursor: null }
  const last = page.at(-1)
  if (last === undefined) return { rows: rowsMapped, nextCursor: null }

  return { rows: rowsMapped, nextCursor: last.created_at }
}
