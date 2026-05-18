import type { SQLiteDatabase } from '../db/sqlite'

import type { SyncResolvePayloadDTO } from '../../shared/schemas/sync.schema'
import { syncTableSchema } from '../../shared/schemas/sync.schema'

import { loadConflict, markConflictResolved } from '../db/repositories/syncConflicts'

import {
  coerceReflectionPayload,
  coerceSessionPayload,
  coerceTaskPayload,
  upsertReflectionRow,
  upsertSessionRow,
  upsertTaskRow,
} from './mergeRemote'

function markDirty(db: SQLiteDatabase, table: ReturnType<typeof syncTableSchema.parse>, rowId: string): void {
  const now = Date.now()
  if (table === 'tasks') {
    db.prepare(`UPDATE tasks SET dirty = 1, updated_at = ? WHERE id = ?`).run(now, rowId)
    return
  }
  if (table === 'task_sessions') {
    db.prepare(`UPDATE task_sessions SET dirty = 1, updated_at = ? WHERE id = ?`).run(now, rowId)
    return
  }
  db.prepare(`UPDATE reflections SET dirty = 1, updated_at = ? WHERE id = ?`).run(now, rowId)
}

function applyUpsert(
  db: SQLiteDatabase,
  table: ReturnType<typeof syncTableSchema.parse>,
  snapshot: Record<string, unknown>,
  dirtyFlag: number,
): void {
  if (table === 'tasks') {
    upsertTaskRow(db, coerceTaskPayload(snapshot), dirtyFlag)
    return
  }
  if (table === 'task_sessions') {
    upsertSessionRow(db, coerceSessionPayload(snapshot), dirtyFlag)
    return
  }
  upsertReflectionRow(db, coerceReflectionPayload(snapshot), dirtyFlag)
}

export function resolveSyncConflict(db: SQLiteDatabase, payload: SyncResolvePayloadDTO): void {
  const row = loadConflict(db, payload.id)
  if (row === null) {
    throw new Error('conflict not found')
  }
  if (row.resolved_at !== null) {
    throw new Error('conflict already resolved')
  }

  let localUnknown: unknown
  let remoteUnknown: unknown
  try {
    localUnknown = JSON.parse(row.local_row_json) as unknown
    remoteUnknown = JSON.parse(row.remote_row_json) as unknown
  } catch {
    throw new Error('conflict payloads are corrupted')
  }
  const local =
    typeof localUnknown === 'object' && localUnknown !== null && !Array.isArray(localUnknown)
      ? (localUnknown as Record<string, unknown>)
      : {}
  const remote =
    typeof remoteUnknown === 'object' && remoteUnknown !== null && !Array.isArray(remoteUnknown)
      ? (remoteUnknown as Record<string, unknown>)
      : {}

  const table = syncTableSchema.parse(row.table_name)

  if (payload.resolution === 'mine') {
    markDirty(db, table, row.row_id)
  } else if (payload.resolution === 'theirs') {
    applyUpsert(db, table, remote, 1)
  } else {
    const merged = payload.resolution.merged
    const composed: Record<string, unknown> = { ...local, ...merged }
    applyUpsert(db, table, composed, 1)
  }

  markConflictResolved(db, payload.id, JSON.stringify({ resolution: payload.resolution }))
}
