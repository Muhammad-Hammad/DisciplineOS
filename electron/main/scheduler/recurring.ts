import crypto from 'node:crypto'

import { RRule } from 'rrule'

import type { SQLiteDatabase } from '../db/sqlite'

import type { TaskRow } from '../db/repositories/tasks'
import { getStableDeviceId } from '../db/repositories/settings'

import { log } from '../logger'

export type MaterializeRecurringArgs = {
  readonly db: SQLiteDatabase
  readonly horizonMs: number
}

function parseRepeatRule(templateStartsAtMs: number, repeatRuleRaw: string): RRule | null {
  try {
    const trimmed = repeatRuleRaw.trim()
    if (trimmed.length === 0) return null
    const stripped = trimmed.toUpperCase().startsWith('RRULE:')
      ? trimmed.slice('RRULE:'.length).trim()
      : trimmed
    const opts = RRule.parseString(stripped)
    opts.dtstart = new Date(templateStartsAtMs)
    return new RRule(opts)
  } catch (err: unknown) {
    log.warn('recurring: invalid repeat_rule', err)
    return null
  }
}

function childExists(db: SQLiteDatabase, parentId: string, startsAt: number): boolean {
  const row = db
    .prepare(
      `SELECT 1 AS o FROM tasks WHERE parent_recurring_id = ? AND starts_at = ? LIMIT 1`,
    )
    .get(parentId, startsAt) as { o: number } | undefined
  return row !== undefined
}

function insertOccurrence(db: SQLiteDatabase, template: TaskRow, occurrenceMs: number): void {
  const id = crypto.randomUUID()
  const now = Date.now()
  const deviceId = getStableDeviceId(db)
  db.prepare(
    `
    INSERT INTO tasks (
      id, title, starts_at, duration_min, status, category, priority,
      work_min, short_break_min, long_break_min, pomodoros_until_long,
      current_pomodoro_index, paused_seconds, repeat_rule, parent_recurring_id,
      dirty, updated_at, reflection_required, device_id
    ) VALUES (
      @id, @title, @starts_at, @duration_min, 'upcoming', @category, @priority,
      @work_min, @short_break_min, @long_break_min, @pomodoros_until_long,
      0, 0, NULL, @parent_id,
      1, @updated_at, @reflection_required, @device_id
    )
  `,
  ).run({
    id,
    title: template.title,
    starts_at: occurrenceMs,
    duration_min: template.duration_min,
    category: template.category,
    priority: template.priority,
    work_min: template.work_min,
    short_break_min: template.short_break_min,
    long_break_min: template.long_break_min,
    pomodoros_until_long: template.pomodoros_until_long,
    parent_id: template.id,
    updated_at: now,
    reflection_required: template.reflection_required,
    device_id: deviceId,
  })
}

/**
 * Materializes up to 10 future instances per recurring template within the rolling horizon.
 */
export function materializeRecurring(args: MaterializeRecurringArgs): number {
  const { db, horizonMs } = args
  const nowMs = Date.now()
  const horizonEnd = nowMs + horizonMs

  const templates = db
    .prepare(
      `
      SELECT *
      FROM tasks
      WHERE repeat_rule IS NOT NULL
        AND TRIM(repeat_rule) <> ''
        AND parent_recurring_id IS NULL
    `,
    )
    .all() as TaskRow[]

  let materialized = 0

  for (const template of templates) {
    const repeatRaw = template.repeat_rule
    if (repeatRaw === null || repeatRaw.trim().length === 0) continue

    const rule = parseRepeatRule(template.starts_at, repeatRaw)
    if (!rule) continue

    const windowStart = new Date(nowMs)
    const windowEnd = new Date(horizonEnd)
    const hits = rule.between(windowStart, windowEnd, true).slice(0, 10)

    for (const dt of hits) {
      const occurrenceMs = dt.getTime()
      if (childExists(db, template.id, occurrenceMs)) continue
      insertOccurrence(db, template, occurrenceMs)
      materialized += 1
    }
  }

  return materialized
}
