import type { SQLiteDatabase } from '../db/sqlite'

/**
 * Idle classification is intentionally pessimistic across suspend windows —
 * Electron cannot replay missed timers while the lid is shut.
 */
export function markOverdueUpcomingAbsent(db: SQLiteDatabase, nowMs: number): void {
  db.prepare(
    `
    UPDATE tasks
    SET status = 'missed-absent', dirty = 1, updated_at = @now
    WHERE status = 'upcoming'
      AND (starts_at + duration_min * 60000) < @now_ms
    `,
  ).run({ now_ms: nowMs, now: nowMs })
}

export function classifyTasksAcrossSuspendGap(
  db: SQLiteDatabase,
  suspendStartMs: number,
  suspendEndMs: number,
): void {
  const nowTs = Date.now()
  db.prepare(
    `
    UPDATE tasks
    SET status = 'missed-absent', dirty = 1, updated_at = @updated
    WHERE status = 'upcoming'
      AND starts_at >= @start
      AND (starts_at + duration_min * 60000) <= @end
    `,
  ).run({ start: suspendStartMs, end: suspendEndMs, updated: nowTs })
}
