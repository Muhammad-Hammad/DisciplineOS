import type { RecapListRowDTO, RecapSummaryDTO } from '@shared/schemas/recap.schema'
import { recapSummarySchema } from '@shared/schemas/recap.schema'

import type { SQLiteDatabase } from '../sqlite'

export function upsertWeeklyRecap(
  db: SQLiteDatabase,
  weekKey: string,
  summary: RecapSummaryDTO,
  createdAtMs: number,
): void {
  const json = JSON.stringify(recapSummarySchema.parse(summary))
  db.prepare(
    `INSERT INTO weekly_recaps(week_key, summary_json, created_at)
     VALUES(?,?,?)
     ON CONFLICT(week_key) DO UPDATE SET
       summary_json = excluded.summary_json,
       created_at = excluded.created_at`,
  ).run(weekKey, json, createdAtMs)
}

export function getWeeklyRecap(db: SQLiteDatabase, weekKey: string): RecapSummaryDTO | null {
  const row = db
    .prepare(`SELECT summary_json FROM weekly_recaps WHERE week_key = ?`)
    .get(weekKey) as { summary_json: string } | undefined
  if (!row) return null
  try {
    const parsed: unknown = JSON.parse(row.summary_json)
    return recapSummarySchema.parse(parsed)
  } catch {
    return null
  }
}

export function listWeeklyRecaps(db: SQLiteDatabase, limit: number): RecapListRowDTO[] {
  const cap = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 200) : 50
  const rows = db
    .prepare(`SELECT week_key, created_at FROM weekly_recaps ORDER BY created_at DESC LIMIT ?`)
    .all(cap) as { week_key: string; created_at: number }[]
  return rows.map((r) => ({ weekKey: r.week_key, createdAt: r.created_at }))
}
