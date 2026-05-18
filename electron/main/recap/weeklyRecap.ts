import cron from 'node-cron'
import type { ScheduledTask } from 'node-cron'
import { format, startOfWeek } from 'date-fns'

import type { RecapSparklinePointDTO, RecapSummaryDTO } from '@shared/schemas/recap.schema'

import { broadcastRenderer } from '../context'
import { upsertWeeklyRecap } from '../db/repositories/recaps'
import type { SQLiteDatabase } from '../db/sqlite'
import { log } from '../logger'
import { notifyIfSupported } from '../notifications/notify'

function countWords(raw: string | null): number {
  if (raw === null || raw.trim().length === 0) return 0
  const parts = raw.trim().split(/\s+/).filter((p) => p.length > 0)
  return parts.length
}

export function composeWeeklyRecapSummary(db: SQLiteDatabase, nowMs: number): RecapSummaryDTO {
  const weekEndMs = nowMs
  const weekStartMs = nowMs - 7 * 86400000
  const weekKey = format(startOfWeek(new Date(nowMs), { weekStartsOn: 1 }), 'yyyy-MM-dd')

  type Agg = { completed: number | null; total: number | null }
  const sessionAgg = db
    .prepare(
      `
    SELECT
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
      COUNT(*) AS total
    FROM task_sessions
    WHERE kind = 'work'
      AND COALESCE(ended_at, started_at) >= ?
      AND COALESCE(ended_at, started_at) < ?
    `,
    )
    .get(weekStartMs, weekEndMs) as Agg

  const sessionsCompleted = sessionAgg.completed ?? 0
  const sessionsTotal = sessionAgg.total ?? 0
  const completionRatePct =
    sessionsTotal > 0 ? Math.round((sessionsCompleted / sessionsTotal) * 100) : 0

  type Cat = { lbl: string; m: number | null }
  const catRows = db
    .prepare(
      `
    SELECT
      CASE
        WHEN category IS NULL OR TRIM(category) = '' THEN '(uncategorized)'
        ELSE category
      END AS lbl,
      COALESCE(SUM(duration_min), 0) AS m
    FROM tasks
    WHERE status = 'completed'
      AND COALESCE(updated_at, starts_at) >= ?
      AND COALESCE(updated_at, starts_at) < ?
    GROUP BY lbl
    ORDER BY m DESC
    LIMIT 1
    `,
    )
    .all(weekStartMs, weekEndMs) as Cat[]

  const topCategory = catRows[0]?.lbl ?? null

  type DayRow = { day_ms: number; done: number | null; tot: number | null }
  const dayRows = db
    .prepare(
      `
    SELECT
      CAST((COALESCE(ended_at, started_at) / 86400000) AS INTEGER) * 86400000 AS day_ms,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS done,
      COUNT(*) AS tot
    FROM task_sessions
    WHERE kind = 'work'
      AND COALESCE(ended_at, started_at) >= ?
      AND COALESCE(ended_at, started_at) < ?
    GROUP BY day_ms
    ORDER BY day_ms ASC
    `,
    )
    .all(weekStartMs, weekEndMs) as DayRow[]

  let worstDayLabel: string | null = null
  let lowest = 1 as number
  for (const row of dayRows) {
    const tot = row.tot ?? 0
    if (tot === 0) continue
    const done = row.done ?? 0
    const rate = done / tot
    const label = format(new Date(row.day_ms), 'EEE')
    if (worstDayLabel === null || rate < lowest - 1e-9) {
      worstDayLabel = label
      lowest = rate
    }
  }

  const dailyRates: RecapSparklinePointDTO[] = dayRows.map((row) => {
    const tot = row.tot ?? 0
    const done = row.done ?? 0
    return {
      dayKey: format(new Date(row.day_ms), 'EEE M/d'),
      completionRatePct: tot > 0 ? Math.round((done / tot) * 100) : 0,
      sessionsTotal: tot,
    }
  })

  const reflectionBodies = db
    .prepare(
      `
    SELECT body FROM reflections
    WHERE created_at >= ?
      AND created_at < ?
    `,
    )
    .all(weekStartMs, weekEndMs) as { body: string | null }[]

  let reflectionWordCount = 0
  for (const rb of reflectionBodies) reflectionWordCount += countWords(rb.body)

  type RefRow = { id: string; body: string | null; created_at: number; title: string }
  const reflList = db
    .prepare(
      `
    SELECT r.id AS id, r.body AS body, r.created_at AS created_at, t.title AS title
    FROM reflections r
    JOIN tasks t ON r.task_id = t.id
    WHERE r.created_at >= ?
      AND r.created_at < ?
    ORDER BY r.created_at DESC
    LIMIT 120
    `,
    )
    .all(weekStartMs, weekEndMs) as RefRow[]

  const reflections = reflList.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: r.created_at,
    taskTitle: r.title,
  }))

  return {
    weekKey,
    weekStartMs,
    weekEndMs,
    completionRatePct,
    sessionsCompleted,
    sessionsTotal,
    topCategory,
    worstDayLabel,
    reflectionWordCount,
    dailyRates,
    reflections,
  }
}

export function runWeeklyRecapNow(getDb: () => SQLiteDatabase, nowMs: number): RecapSummaryDTO {
  const db = getDb()
  const summary = composeWeeklyRecapSummary(db, nowMs)
  upsertWeeklyRecap(db, summary.weekKey, summary, nowMs)
  return summary
}

export type WeeklyRecapScheduleDeps = {
  readonly getDb: () => SQLiteDatabase
}

/**
 * Scheduled Sunday 18:00 local machine time via node-cron.
 */
export function scheduleWeeklyRecap(deps: WeeklyRecapScheduleDeps): ScheduledTask {
  return cron.schedule(
    '0 18 * * 0',
    (): void => {
      try {
        const nowMs = Date.now()
        const summary = runWeeklyRecapNow(deps.getDb, nowMs)
        const top = summary.topCategory ?? 'uncategorized'
        const bodyParts = [
          `${String(summary.completionRatePct)}% completion across ${String(summary.sessionsTotal)} sessions.`,
          `Top category: ${top}.`,
        ]
        notifyIfSupported(
          {
            title: 'Weekly recap ready',
            body: bodyParts.join(' '),
          },
          (): void => {
            broadcastRenderer('navigate', { path: `/recap/${summary.weekKey}` })
          },
        )
      } catch (err: unknown) {
        log.error('weekly recap job', err)
      }
    },
  )
}
