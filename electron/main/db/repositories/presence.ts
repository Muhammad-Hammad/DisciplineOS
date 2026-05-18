/* eslint-disable @typescript-eslint/no-unnecessary-condition -- indexed reads are guarded for empty windows */
import type { SQLiteDatabase } from '../sqlite'

export function insertPresence(db: SQLiteDatabase, ts: number, idleSeconds: number): void {
  db.prepare(`INSERT INTO presence_log (ts, idle_seconds) VALUES (?, ?)`).run(ts, idleSeconds)
}

export function presenceMaxGapMs(
  db: SQLiteDatabase,
  windowStartMs: number,
  windowEndMs: number,
): number {
  type Row = { ts: number; idle_seconds: number }
  const rows = db
    .prepare(
      `
      SELECT ts, idle_seconds FROM presence_log
      WHERE ts >= ? AND ts <= ?
      ORDER BY ts ASC
      `,
    )
    .all(windowStartMs, windowEndMs) as Row[]

  if (rows.length === 0) return windowEndMs - windowStartMs

  const firstRow = rows[0]
  if (firstRow === undefined) return windowEndMs - windowStartMs
  let maxGap = Math.max(0, firstRow.ts - windowStartMs)

  for (let i = 1; i < rows.length; i += 1) {
    const prevCandidate = rows[i - 1]
    const curCandidate = rows[i]
    if (prevCandidate === undefined || curCandidate === undefined) {
      continue
    }
    const inactiveMs = prevCandidate.idle_seconds * 1000
    const slice = Math.max(0, curCandidate.ts - prevCandidate.ts - inactiveMs)
    maxGap = Math.max(maxGap, slice)
  }

  const trailing = rows[rows.length - 1]
  if (trailing === undefined) return maxGap
  const tailGap = Math.max(0, windowEndMs - trailing.ts)

  return Math.max(maxGap, tailGap)
}
