import crypto from 'node:crypto'

import type {
  SyncConflictListItemDTO,
  SyncTableNameDTO,
} from '../../../shared/schemas/sync.schema'
import {
  syncConflictListItemSchema,
  syncTableSchema,
} from '../../../shared/schemas/sync.schema'
import type { SQLiteDatabase } from '../sqlite'

export type PersistedConflictRow = {
  id: string
  table_name: string
  row_id: string
  local_row_json: string
  remote_row_json: string
  detected_at: number
  resolved_at: number | null
  resolution: string | null
}

export function insertUnresolvedConflict(db: SQLiteDatabase, input: {
  tableName: SyncTableNameDTO
  rowId: string
  localRow: Record<string, unknown>
  remoteRow: Record<string, unknown>
}): string {
  const id = crypto.randomUUID()
  const now = Date.now()
  db.prepare(
    `
    INSERT INTO conflicts (
      id, table_name, row_id, local_row_json, remote_row_json, detected_at, resolved_at, resolution
    ) VALUES (@id, @table_name, @row_id, @local_row_json, @remote_row_json, @detected_at, NULL, NULL)
  `,
  ).run({
    id,
    table_name: input.tableName,
    row_id: input.rowId,
    local_row_json: JSON.stringify(input.localRow),
    remote_row_json: JSON.stringify(input.remoteRow),
    detected_at: now,
  })
  return id
}

export function countUnresolvedConflicts(db: SQLiteDatabase): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS c FROM conflicts WHERE resolved_at IS NULL`)
    .get() as { c: number }
  return row.c
}

export function listUnresolvedConflicts(db: SQLiteDatabase): SyncConflictListItemDTO[] {
  const rows = db
    .prepare(
      `
    SELECT id, table_name, row_id, local_row_json, remote_row_json, detected_at
    FROM conflicts
    WHERE resolved_at IS NULL
    ORDER BY detected_at DESC
  `,
    )
    .all() as Omit<PersistedConflictRow, 'resolved_at' | 'resolution'>[]

  const out: SyncConflictListItemDTO[] = []
  for (const r of rows) {
    let localRow: Record<string, unknown> = {}
    let remoteRow: Record<string, unknown> = {}
    try {
      const lp: unknown = JSON.parse(r.local_row_json)
      localRow =
        typeof lp === 'object' && lp !== null && !Array.isArray(lp)
          ? (lp as Record<string, unknown>)
          : {}
      const rp: unknown = JSON.parse(r.remote_row_json)
      remoteRow =
        typeof rp === 'object' && rp !== null && !Array.isArray(rp)
          ? (rp as Record<string, unknown>)
          : {}
    } catch {
      localRow = {}
      remoteRow = {}
    }
    out.push(
      syncConflictListItemSchema.parse({
        id: r.id,
        tableName: syncTableSchema.parse(r.table_name),
        rowId: r.row_id,
        detectedAtMs: r.detected_at,
        localRow,
        remoteRow,
      }),
    )
  }
  return out
}

export function loadConflict(db: SQLiteDatabase, id: string): PersistedConflictRow | null {
  const row = db
    .prepare(
      `
    SELECT id, table_name, row_id, local_row_json, remote_row_json,
           detected_at, resolved_at, resolution
    FROM conflicts WHERE id = ?
  `,
    )
    .get(id) as PersistedConflictRow | undefined
  return row ?? null
}

export function markConflictResolved(
  db: SQLiteDatabase,
  id: string,
  resolutionPayload: string,
): void {
  db.prepare(
    `
    UPDATE conflicts
    SET resolved_at = ?, resolution = ?
    WHERE id = ?
  `,
  ).run(Date.now(), resolutionPayload, id)
}
