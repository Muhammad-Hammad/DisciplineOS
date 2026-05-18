import { writeFileSync } from 'node:fs'

import { ipcMain } from 'electron'
import { z } from 'zod'

import type { HeatmapBucketDTO } from '../../shared/api'
import type { SQLiteDatabase } from '../db/sqlite'
import { listReflectionsPaged } from '../db/repositories/reflections'

import { IPC_CHANNELS } from './channels'

function todayRange(nowMs: number): { s: number; e: number } {
  const d = new Date(nowMs)
  d.setHours(0, 0, 0, 0)
  const s = d.getTime()
  return { s, e: s + 86400000 }
}

const reflectionsQuery = z.object({
  cursor: z.number().nullable(),
  limit: z.number().int().min(1).max(200),
  query: z.string(),
})

function csvEscape(value: string): string {
  if (value.includes('"') || value.includes(',') || value.includes('\n')) {
    return `"${value.replaceAll('"', '""')}"`
  }
  return value
}

export function registerAnalyticsHandlers(dep: { getDb: () => SQLiteDatabase }): void {
  ipcMain.handle(IPC_CHANNELS.invoke.analytics.summary, (): unknown => {
    const db = dep.getDb()
    const { s, e } = todayRange(Date.now())
    const pomRow = db
      .prepare(
        `SELECT COUNT(*) AS c FROM task_sessions
          WHERE status = 'completed' AND kind='work'
            AND COALESCE(ended_at, started_at) >= ? AND COALESCE(ended_at, started_at) < ?`,
      )
      .get(s, e) as { c: number }
    const taskRow = db
      .prepare(
        `SELECT COUNT(*) AS c FROM tasks
          WHERE status='completed' AND updated_at >= ? AND updated_at < ?`,
      )
      .get(s, e) as { c: number }
    const minRow = db
      .prepare(
        `SELECT COALESCE(SUM(duration_min),0) AS m FROM tasks
          WHERE status='completed' AND updated_at >= ? AND updated_at < ?`,
      )
      .get(s, e) as { m: number }

    return {
      completedPomodoros: pomRow.c,
      completedTasks: taskRow.c,
      minutesWorked: minRow.m,
    }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.analytics.heatmap, (_evt, payload: unknown): unknown => {
    const monthsBack = z.number().int().min(1).max(36).parse(payload)
    const cutoff = Date.now() - monthsBack * 31 * 86400000
    type Row = { day_ms: number; mins: number }
    const rows = dep
      .getDb()
      .prepare(
        `
        SELECT
          CAST((COALESCE(ended_at, started_at) / 86400000) AS INTEGER) * 86400000 AS day_ms,
          SUM((COALESCE(ended_at, started_at) - started_at) / 60000.0) AS mins
        FROM task_sessions
        WHERE status = 'completed' AND kind = 'work'
          AND COALESCE(ended_at, started_at) >= ?
        GROUP BY day_ms
        ORDER BY day_ms ASC
        `,
      )
      .all(cutoff) as Row[]
    const out: HeatmapBucketDTO[] = rows.map((r) => ({
      dayMs: r.day_ms,
      minutesWorked: Math.round(r.mins),
    }))
    return out
  })

  ipcMain.handle(IPC_CHANNELS.invoke.analytics.categoryBreakdown, (_evt, payload: unknown): unknown => {
    const monthsBack = z.number().int().min(1).max(36).parse(payload)
    const cutoffMs = Date.now() - monthsBack * 31 * 86400000
    type Row = { lbl: string; mins: number }
    const rows = dep
      .getDb()
      .prepare(
        `
        SELECT
          CASE
            WHEN category IS NULL OR TRIM(category) = '' THEN '(uncategorized)'
            ELSE category
          END AS lbl,
          COALESCE(SUM(duration_min), 0) AS mins
        FROM tasks
        WHERE status = 'completed' AND COALESCE(updated_at, starts_at) >= ?
        GROUP BY lbl
        ORDER BY mins DESC
        `,
      )
      .all(cutoffMs) as Row[]
    return rows.map((r) => ({ label: r.lbl, minutes: Math.round(r.mins) }))
  })

  ipcMain.handle(
    IPC_CHANNELS.invoke.analytics.reflections,
    (_evt, payload: unknown): unknown => {
      const q = reflectionsQuery.parse(payload)
      const page = listReflectionsPaged(dep.getDb(), {
        afterId: q.cursor,
        limit: q.limit,
        query: q.query,
      })
      return { items: page.rows, nextCursor: page.nextCursor }
    },
  )

  ipcMain.handle(IPC_CHANNELS.invoke.analytics.exportCsv, (_evt, payload: unknown): unknown => {
    const filePathPayload = z.object({ filePath: z.string().min(1) }).parse(payload)

    try {
      const db = dep.getDb()
      const rows = db
        .prepare(
          `
          SELECT r.id AS id, r.session_id AS sid, r.task_id AS tid, r.body AS body,
                 r.status AS status, r.created_at AS cat, t.title AS title
          FROM reflections r
          JOIN tasks t ON t.id = r.task_id
          ORDER BY r.created_at DESC
          `,
        )
        .all() as Array<{
        id: string
        sid: string
        tid: string
        body: string | null
        status: string
        cat: number
        title: string
      }>

      const headers = ['id', 'sessionId', 'taskId', 'taskTitle', 'status', 'createdAtIso', 'body']
      const lines = [headers.join(',')]
      for (const r of rows) {
        const created = new Date(r.cat).toISOString()
        const line = [
          csvEscape(r.id),
          csvEscape(r.sid),
          csvEscape(r.tid),
          csvEscape(r.title),
          csvEscape(r.status),
          csvEscape(created),
          csvEscape(r.body ?? ''),
        ].join(',')
        lines.push(line)
      }
      writeFileSync(filePathPayload.filePath, lines.join('\n'), 'utf8')
      return { ok: true as const, path: filePathPayload.filePath }
    } catch (err) {
      return {
        ok: false as const,
        path: null,
        error: err instanceof Error ? err.message : 'export failed',
      }
    }
  })
}
