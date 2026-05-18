import { log } from '../logger'

import type { SQLiteDatabase } from '../db/sqlite'

import type { ReflectionRow } from '../db/repositories/reflections'
import { getStableDeviceId } from '../db/repositories/settings'
import type { SessionRow } from '../db/repositories/sessions'
import type { TaskRow } from '../db/repositories/tasks'
import { insertUnresolvedConflict } from '../db/repositories/syncConflicts'
import { getSyncStateNumeric, setSyncState } from '../db/repositories/syncState'

import type { SyncAdapter, SyncBatch } from './SyncAdapter'

import {
  reflectionLedgerTs,
  remoteWinsOnTie,
  sessionLedgerTs,
  taskLedgerTs,
  upsertReflectionRow,
  upsertSessionRow,
  upsertTaskRow,
} from './mergeRemote'

import { syncResultSchema, type SyncResultDTO } from '../../shared/schemas/sync.schema'

export function collectDirtyTasks(db: SQLiteDatabase): TaskRow[] {
  return db.prepare(`SELECT * FROM tasks WHERE dirty = 1`).all() as TaskRow[]
}

export function collectDirtySessions(db: SQLiteDatabase): SessionRow[] {
  return db.prepare(`SELECT * FROM task_sessions WHERE dirty = 1`).all() as SessionRow[]
}

export function collectDirtyReflections(db: SQLiteDatabase): ReflectionRow[] {
  return db.prepare(`SELECT * FROM reflections WHERE dirty = 1`).all() as ReflectionRow[]
}

function clearDirtyForIds(db: SQLiteDatabase, tableSql: string, ids: readonly string[]): void {
  if (ids.length === 0) return
  const chunkSize = 200
  for (let offset = 0; offset < ids.length; offset += chunkSize) {
    const slice = ids.slice(offset, offset + chunkSize)
    const marks = slice.map(() => '?').join(', ')
    db.prepare(`UPDATE ${tableSql} SET dirty = 0 WHERE id IN (${marks})`).run(...slice)
  }
}

function reconcilePullBatch(db: SQLiteDatabase, batch: SyncBatch): { merged: number } {
  let merged = 0

  const mergeTask = (incoming: TaskRow, dirtyFlag: number, local: TaskRow | undefined): boolean => {
    if (local === undefined) {
      upsertTaskRow(db, incoming, dirtyFlag)
      return true
    }
    const lm = taskLedgerTs(local)
    const rm = taskLedgerTs(incoming)
    if (rm > lm) {
      upsertTaskRow(db, incoming, dirtyFlag)
      return true
    }
    if (rm < lm) return false
    if (remoteWinsOnTie(incoming.device_id, local.device_id)) {
      upsertTaskRow(db, incoming, dirtyFlag)
      return true
    }
    return false
  }

  const mergeSession = (
    incoming: SessionRow,
    dirtyFlag: number,
    local: SessionRow | undefined,
  ): boolean => {
    if (local === undefined) {
      upsertSessionRow(db, incoming, dirtyFlag)
      return true
    }
    const lm = sessionLedgerTs(local)
    const rm = sessionLedgerTs(incoming)
    if (rm > lm) {
      upsertSessionRow(db, incoming, dirtyFlag)
      return true
    }
    if (rm < lm) return false
    if (remoteWinsOnTie(incoming.device_id, local.device_id)) {
      upsertSessionRow(db, incoming, dirtyFlag)
      return true
    }
    return false
  }

  const mergeReflection = (
    incoming: ReflectionRow,
    dirtyFlag: number,
    local: ReflectionRow | undefined,
  ): boolean => {
    if (local === undefined) {
      upsertReflectionRow(db, incoming, dirtyFlag)
      return true
    }
    const lm = reflectionLedgerTs(local)
    const rm = reflectionLedgerTs(incoming)
    if (rm > lm) {
      upsertReflectionRow(db, incoming, dirtyFlag)
      return true
    }
    if (rm < lm) return false
    if (remoteWinsOnTie(incoming.device_id, local.device_id)) {
      upsertReflectionRow(db, incoming, dirtyFlag)
      return true
    }
    return false
  }

  for (const incoming of batch.rows.tasks) {
    const localRow = db
      .prepare(`SELECT * FROM tasks WHERE id = ?`)
      .get(incoming.id) as TaskRow | undefined
    if (mergeTask(incoming, 0, localRow)) merged += 1
  }

  for (const incoming of batch.rows.sessions) {
    const localRow = db
      .prepare(`SELECT * FROM task_sessions WHERE id = ?`)
      .get(incoming.id) as SessionRow | undefined
    if (mergeSession(incoming, 0, localRow)) merged += 1
  }

  for (const incoming of batch.rows.reflections) {
    const localRow = db
      .prepare(`SELECT * FROM reflections WHERE id = ?`)
      .get(incoming.id) as ReflectionRow | undefined
    if (mergeReflection(incoming, 0, localRow)) merged += 1
  }

  return { merged }
}

export function reconcilePullIntoDb(db: SQLiteDatabase, batch: SyncBatch): { merged: number } {
  return reconcilePullBatch(db, batch)
}

export async function runSync(adapter: SyncAdapter, db: SQLiteDatabase): Promise<SyncResultDTO> {
  const deviceId = getStableDeviceId(db)
  const since = getSyncStateNumeric(db, 'last_synced_at', 0)

  const dirtyTasks = collectDirtyTasks(db)
  const dirtySessions = collectDirtySessions(db)
  const dirtyRefs = collectDirtyReflections(db)

  const outgoing: SyncBatch = {
    deviceId,
    since,
    rows: {
      tasks: dirtyTasks,
      sessions: dirtySessions,
      reflections: dirtyRefs,
    },
  }

  log.info(
    `[sync] push dirty tasks=${String(dirtyTasks.length)} sessions=${String(dirtySessions.length)} reflections=${String(dirtyRefs.length)}`,
  )

  try {
    const outcome = await adapter.push(outgoing)

    const conflictTaskIds = new Set<string>()
    const conflictSessionIds = new Set<string>()
    const conflictRefIds = new Set<string>()

    let newConflicts = 0

    for (const c of outcome.conflicts) {
      newConflicts += 1
      if (c.tableName === 'tasks') conflictTaskIds.add(c.rowId)
      if (c.tableName === 'task_sessions') conflictSessionIds.add(c.rowId)
      if (c.tableName === 'reflections') conflictRefIds.add(c.rowId)
      insertUnresolvedConflict(db, {
        tableName: c.tableName,
        rowId: c.rowId,
        localRow: c.localRow,
        remoteRow: c.remoteRow,
      })
    }

    clearDirtyForIds(
      db,
      'tasks',
      dirtyTasks.filter((t) => !conflictTaskIds.has(t.id)).map((t) => t.id),
    )
    clearDirtyForIds(
      db,
      'task_sessions',
      dirtySessions.filter((s) => !conflictSessionIds.has(s.id)).map((s) => s.id),
    )
    clearDirtyForIds(
      db,
      'reflections',
      dirtyRefs.filter((r) => !conflictRefIds.has(r.id)).map((r) => r.id),
    )

    const pushed =
      dirtyTasks.filter((t) => !conflictTaskIds.has(t.id)).length +
      dirtySessions.filter((s) => !conflictSessionIds.has(s.id)).length +
      dirtyRefs.filter((r) => !conflictRefIds.has(r.id)).length

    const pullBatch = await adapter.pull({ since, deviceId })
    const reconcile = reconcilePullBatch(db, pullBatch)

    setSyncState(db, 'last_synced_at', String(Date.now()))

    return syncResultSchema.parse({
      pushed,
      pulled: reconcile.merged,
      conflicts: newConflicts,
    })
  } catch (err: unknown) {
    log.error('[sync] run failed', err)
    throw err
  }
}
