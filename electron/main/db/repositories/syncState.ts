import type { SQLiteDatabase } from '../sqlite'

export function getSyncStateNumeric(db: SQLiteDatabase, key: string, fallback: number): number {
  const row = db.prepare(`SELECT value FROM sync_state WHERE key = ?`).get(key) as
    | { value: string }
    | undefined
  if (!row) return fallback
  const n = Number.parseInt(row.value, 10)
  return Number.isFinite(n) ? n : fallback
}

export function setSyncState(db: SQLiteDatabase, key: string, value: string): void {
  db.prepare(
    `INSERT INTO sync_state(key, value) VALUES (?,?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value)
}
