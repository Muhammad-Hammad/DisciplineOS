import type { SQLiteDatabase } from '../db/sqlite'

import type { ReflectionRow } from '../db/repositories/reflections'
import type { SessionRow } from '../db/repositories/sessions'
import type { TaskRow } from '../db/repositories/tasks'

function str(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v
  if (v === undefined || v === null) return fallback
  if (typeof v === 'number') {
    return Number.isFinite(v) ? String(v) : fallback
  }
  if (typeof v === 'boolean') {
    return v ? 'true' : 'false'
  }
  try {
    return JSON.stringify(v)
  } catch {
    return fallback
  }
}

function nullableStr(v: unknown): string | null {
  const s = str(v)
  return s.length === 0 ? null : s
}

function num(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v)
  if (typeof v === 'string' && v.trim().length > 0) {
    const parsed = Number.parseInt(v, 10)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

export function coerceTaskPayload(raw: Record<string, unknown>): TaskRow {
  return {
    id: str(raw['id']),
    title: str(raw['title'], 'Untitled'),
    starts_at: num(raw['starts_at']),
    duration_min: num(raw['duration_min'], 25),
    status: str(raw['status'], 'upcoming') as TaskRow['status'],
    category: nullableStr(raw['category']),
    priority: num(raw['priority'], 3),
    work_min: num(raw['work_min'], 25),
    short_break_min: num(raw['short_break_min'], 5),
    long_break_min: num(raw['long_break_min'], 15),
    pomodoros_until_long: num(raw['pomodoros_until_long'], 4),
    current_pomodoro_index: num(raw['current_pomodoro_index'], 0),
    paused_seconds: num(raw['paused_seconds'], 0),
    repeat_rule: nullableStr(raw['repeat_rule']),
    parent_recurring_id: nullableStr(raw['parent_recurring_id']),
    dirty: num(raw['dirty'], 0),
    updated_at:
      raw['updated_at'] === undefined || raw['updated_at'] === null
        ? null
        : num(raw['updated_at'], 0),
    reflection_required: num(raw['reflection_required'], 1),
    device_id: nullableStr(raw['device_id']),
  }
}

export function coerceSessionPayload(raw: Record<string, unknown>): SessionRow {
  return {
    id: str(raw['id']),
    task_id: str(raw['task_id']),
    kind: str(raw['kind'], 'work') as SessionRow['kind'],
    started_at: num(raw['started_at']),
    ended_at:
      raw['ended_at'] === undefined || raw['ended_at'] === null ? null : num(raw['ended_at'], 0),
    status: str(raw['status'], 'upcoming') as SessionRow['status'],
    notification_sent_at:
      raw['notification_sent_at'] === undefined || raw['notification_sent_at'] === null
        ? null
        : num(raw['notification_sent_at'], 0),
    device_id: nullableStr(raw['device_id']),
    dirty: num(raw['dirty'], 0),
    updated_at:
      raw['updated_at'] === undefined || raw['updated_at'] === null
        ? null
        : num(raw['updated_at'], 0),
  }
}

export function coerceReflectionPayload(raw: Record<string, unknown>): ReflectionRow {
  return {
    id: str(raw['id']),
    session_id: str(raw['session_id']),
    task_id: str(raw['task_id']),
    body: nullableStr(raw['body']),
    status: str(raw['status'], 'pending') as ReflectionRow['status'],
    created_at: num(raw['created_at']),
    device_id: nullableStr(raw['device_id']),
    dirty: num(raw['dirty'], 0),
    updated_at:
      raw['updated_at'] === undefined || raw['updated_at'] === null
        ? null
        : num(raw['updated_at'], 0),
  }
}

export function upsertTaskRow(db: SQLiteDatabase, row: TaskRow, dirtyFlag: number): void {
  db.prepare(
    `
    INSERT INTO tasks (
      id, title, starts_at, duration_min, status, category, priority,
      work_min, short_break_min, long_break_min, pomodoros_until_long,
      current_pomodoro_index, paused_seconds, repeat_rule, parent_recurring_id,
      dirty, updated_at, reflection_required, device_id
    ) VALUES (
      @id, @title, @starts_at, @duration_min, @status, @category, @priority,
      @work_min, @short_break_min, @long_break_min, @pomodoros_until_long,
      @current_pomodoro_index, @paused_seconds, @repeat_rule, @parent_recurring_id,
      @dirty, @updated_at, @reflection_required, @device_id
    )
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      starts_at = excluded.starts_at,
      duration_min = excluded.duration_min,
      status = excluded.status,
      category = excluded.category,
      priority = excluded.priority,
      work_min = excluded.work_min,
      short_break_min = excluded.short_break_min,
      long_break_min = excluded.long_break_min,
      pomodoros_until_long = excluded.pomodoros_until_long,
      current_pomodoro_index = excluded.current_pomodoro_index,
      paused_seconds = excluded.paused_seconds,
      repeat_rule = excluded.repeat_rule,
      parent_recurring_id = excluded.parent_recurring_id,
      dirty = excluded.dirty,
      updated_at = excluded.updated_at,
      reflection_required = excluded.reflection_required,
      device_id = excluded.device_id
  `,
  ).run({
    id: row.id,
    title: row.title,
    starts_at: row.starts_at,
    duration_min: row.duration_min,
    status: row.status,
    category: row.category,
    priority: row.priority,
    work_min: row.work_min,
    short_break_min: row.short_break_min,
    long_break_min: row.long_break_min,
    pomodoros_until_long: row.pomodoros_until_long,
    current_pomodoro_index: row.current_pomodoro_index,
    paused_seconds: row.paused_seconds,
    repeat_rule: row.repeat_rule,
    parent_recurring_id: row.parent_recurring_id,
    dirty: dirtyFlag,
    updated_at: row.updated_at ?? Date.now(),
    reflection_required: row.reflection_required,
    device_id: row.device_id,
  })
}

export function upsertSessionRow(db: SQLiteDatabase, row: SessionRow, dirtyFlag: number): void {
  db.prepare(
    `
    INSERT INTO task_sessions (
      id, task_id, kind, started_at, ended_at, status, notification_sent_at,
      device_id, dirty, updated_at
    ) VALUES (
      @id, @task_id, @kind, @started_at, @ended_at, @status, @notification_sent_at,
      @device_id, @dirty, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      task_id = excluded.task_id,
      kind = excluded.kind,
      started_at = excluded.started_at,
      ended_at = excluded.ended_at,
      status = excluded.status,
      notification_sent_at = excluded.notification_sent_at,
      device_id = excluded.device_id,
      dirty = excluded.dirty,
      updated_at = excluded.updated_at
  `,
  ).run({
    id: row.id,
    task_id: row.task_id,
    kind: row.kind,
    started_at: row.started_at,
    ended_at: row.ended_at,
    status: row.status,
    notification_sent_at: row.notification_sent_at,
    device_id: row.device_id,
    dirty: dirtyFlag,
    updated_at: row.updated_at ?? row.started_at,
  })
}

export function upsertReflectionRow(db: SQLiteDatabase, row: ReflectionRow, dirtyFlag: number): void {
  db.prepare(
    `
    INSERT INTO reflections (
      id, session_id, task_id, body, status, created_at, device_id, dirty, updated_at
    ) VALUES (
      @id, @session_id, @task_id, @body, @status, @created_at,
      @device_id, @dirty, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      session_id = excluded.session_id,
      task_id = excluded.task_id,
      body = excluded.body,
      status = excluded.status,
      created_at = excluded.created_at,
      device_id = excluded.device_id,
      dirty = excluded.dirty,
      updated_at = excluded.updated_at
  `,
  ).run({
    id: row.id,
    session_id: row.session_id,
    task_id: row.task_id,
    body: row.body,
    status: row.status,
    created_at: row.created_at,
    device_id: row.device_id,
    dirty: dirtyFlag,
    updated_at: row.updated_at ?? row.created_at,
  })
}

export function taskLedgerTs(row: TaskRow): number {
  return row.updated_at ?? 0
}

export function sessionLedgerTs(row: SessionRow): number {
  return row.updated_at ?? row.started_at
}

export function reflectionLedgerTs(row: ReflectionRow): number {
  return row.updated_at ?? row.created_at
}

export function remoteWinsOnTie(remoteDeviceId: string | null, localDeviceId: string | null): boolean {
  const r = remoteDeviceId ?? ''
  const l = localDeviceId ?? ''
  return r < l
}
