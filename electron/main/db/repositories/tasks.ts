import crypto from 'node:crypto'

import type { SQLiteDatabase } from '../sqlite'

import type { TaskDTO, CreateTaskInputDTO, UpdateTaskInputDTO } from '../../../shared/schemas/task.schema'
import { taskSchema } from '../../../shared/schemas/task.schema'

import { getStableDeviceId } from './settings'

export type TaskRow = {
  id: string
  title: string
  starts_at: number
  duration_min: number
  status: TaskDTO['status']
  category: string | null
  priority: number
  work_min: number
  short_break_min: number
  long_break_min: number
  pomodoros_until_long: number
  current_pomodoro_index: number
  paused_seconds: number
  repeat_rule: string | null
  parent_recurring_id: string | null
  dirty: number
  updated_at: number | null
  reflection_required: number
  device_id: string | null
}

function rowToDto(row: TaskRow): TaskDTO {
  const mapped = {
    id: row.id,
    title: row.title,
    startsAt: row.starts_at,
    durationMin: row.duration_min,
    status: row.status,
    category: row.category,
    priority: row.priority,
    workMin: row.work_min,
    shortBreakMin: row.short_break_min,
    longBreakMin: row.long_break_min,
    pomodorosUntilLong: row.pomodoros_until_long,
    currentPomodoroIndex: row.current_pomodoro_index,
    pausedSeconds: row.paused_seconds,
    repeatRule: row.repeat_rule,
    parentRecurringId: row.parent_recurring_id,
    dirty: row.dirty === 1,
    updatedAt: row.updated_at,
    reflectionRequired: row.reflection_required === 1,
  }
  return taskSchema.parse(mapped)
}

export function listTodayTasks(db: SQLiteDatabase, dayStartMs: number, dayEndMs: number): TaskDTO[] {
  const rows = db
    .prepare(
      `
      SELECT *
      FROM tasks
      WHERE starts_at >= ? AND starts_at < ?
      ORDER BY starts_at ASC
    `,
    )
    .all(dayStartMs, dayEndMs) as TaskRow[]
  return rows.map(rowToDto)
}

export function upsertTask(db: SQLiteDatabase, input: CreateTaskInputDTO & { id?: string }): TaskDTO {
  const id = input.id ?? crypto.randomUUID()
  const now = Date.now()

  const existing = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as TaskRow | undefined

  const authoringDevice =
    existing !== undefined &&
    existing.device_id !== null &&
    existing.device_id.trim().length > 0
      ? existing.device_id
      : getStableDeviceId(db)

  const dto: TaskDTO = rowToDto({
    id,
    title: input.title,
    starts_at: input.startsAt,
    duration_min: input.durationMin,
    status: existing?.status ?? 'upcoming',
    category: input.category ?? existing?.category ?? null,
    priority: input.priority ?? existing?.priority ?? 3,
    work_min: input.workMin ?? existing?.work_min ?? 25,
    short_break_min: input.shortBreakMin ?? existing?.short_break_min ?? 5,
    long_break_min: input.longBreakMin ?? existing?.long_break_min ?? 15,
    pomodoros_until_long: input.pomodorosUntilLong ?? existing?.pomodoros_until_long ?? 4,
    current_pomodoro_index: existing?.current_pomodoro_index ?? 0,
    paused_seconds: existing?.paused_seconds ?? 0,
    repeat_rule: input.repeatRule ?? existing?.repeat_rule ?? null,
    parent_recurring_id: existing?.parent_recurring_id ?? null,
    dirty: 1,
    updated_at: now,
    reflection_required: existing?.reflection_required ?? 1,
    device_id: authoringDevice,
  })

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
    id: dto.id,
    title: dto.title,
    starts_at: dto.startsAt,
    duration_min: dto.durationMin,
    status: dto.status,
    category: dto.category,
    priority: dto.priority,
    work_min: dto.workMin,
    short_break_min: dto.shortBreakMin,
    long_break_min: dto.longBreakMin,
    pomodoros_until_long: dto.pomodorosUntilLong,
    current_pomodoro_index: dto.currentPomodoroIndex,
    paused_seconds: dto.pausedSeconds,
    repeat_rule: dto.repeatRule,
    parent_recurring_id: dto.parentRecurringId,
    dirty: dto.dirty ? 1 : 0,
    updated_at: dto.updatedAt,
    reflection_required: dto.reflectionRequired ? 1 : 0,
    device_id: authoringDevice,
  })

  return dto
}

export function updateTask(db: SQLiteDatabase, input: UpdateTaskInputDTO): TaskDTO {
  const existing = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(input.id) as TaskRow | undefined
  if (!existing) {
    throw new Error(`Task not found: ${input.id}`)
  }
  const current = rowToDto(existing)
  const merged: CreateTaskInputDTO & { id: string } = {
    id: current.id,
    title: input.title ?? current.title,
    startsAt: input.startsAt ?? current.startsAt,
    durationMin: input.durationMin ?? current.durationMin,
    category: input.category ?? current.category ?? undefined,
    priority: input.priority ?? current.priority,
    workMin: input.workMin ?? current.workMin,
    shortBreakMin: input.shortBreakMin ?? current.shortBreakMin,
    longBreakMin: input.longBreakMin ?? current.longBreakMin,
    pomodorosUntilLong: input.pomodorosUntilLong ?? current.pomodorosUntilLong,
    repeatRule: input.repeatRule === undefined ? current.repeatRule : input.repeatRule,
  }
  return upsertTask(db, merged)
}

export function updateTaskStatus(db: SQLiteDatabase, taskId: string, status: TaskDTO['status']): void {
  db.prepare(
    `
    UPDATE tasks
    SET status = ?, dirty = 1, updated_at = ?
    WHERE id = ?
  `,
  ).run(status, Date.now(), taskId)
}

export function updateTaskFields(
  db: SQLiteDatabase,
  taskId: string,
  patch: Partial<Pick<TaskDTO, 'pausedSeconds' | 'currentPomodoroIndex' | 'startsAt' | 'dirty'>>,
): void {
  const sets: string[] = []
  const values: Record<string, string | number> = { id: taskId, now: Date.now() }

  if (patch.pausedSeconds !== undefined) {
    sets.push('paused_seconds = @paused_seconds')
    values['paused_seconds'] = patch.pausedSeconds
  }
  if (patch.currentPomodoroIndex !== undefined) {
    sets.push('current_pomodoro_index = @cpi')
    values['cpi'] = patch.currentPomodoroIndex
  }
  if (patch.startsAt !== undefined) {
    sets.push('starts_at = @starts_at')
    values['starts_at'] = patch.startsAt
  }
  if (patch.dirty !== undefined) {
    sets.push('dirty = @dirty')
    values['dirty'] = patch.dirty ? 1 : 0
  }

  if (sets.length === 0) return

  if (patch.dirty === undefined) {
    sets.unshift('dirty = 1')
  }

  sets.push('updated_at = @now')

  db.prepare(
    `
    UPDATE tasks
    SET ${sets.join(', ')}
    WHERE id = @id
  `,
  ).run(values)
}

export function deleteTask(db: SQLiteDatabase, id: string): void {
  db.prepare(`DELETE FROM tasks WHERE id = ?`).run(id)
}

export function getTask(db: SQLiteDatabase, id: string): TaskDTO | null {
  const row = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id) as TaskRow | undefined
  return row ? rowToDto(row) : null
}

export const getById = getTask

export type RecurringTemplatePatchDTO = Partial<{
  title: string
  startsAt: number
  durationMin: number
  category: string | null
  priority: number
  workMin: number
  shortBreakMin: number
  longBreakMin: number
  pomodorosUntilLong: number
  repeatRule: string | null
}>

export function getRecurringChildren(
  db: SQLiteDatabase,
  parentId: string,
  fromTs: number,
): TaskDTO[] {
  const rows = db
    .prepare(
      `
      SELECT * FROM tasks
      WHERE parent_recurring_id = ?
        AND starts_at >= ?
      ORDER BY starts_at ASC
    `,
    )
    .all(parentId, fromTs) as TaskRow[]
  return rows.map(rowToDto)
}

export function deleteUnstartedFutureChildren(
  db: SQLiteDatabase,
  parentId: string,
  fromTsExclusive: number,
): number {
  const res = db
    .prepare(
      `
      DELETE FROM tasks
      WHERE parent_recurring_id = ?
        AND status = 'upcoming'
        AND starts_at > ?
    `,
    )
    .run(parentId, fromTsExclusive)
  return typeof res.changes === 'number' ? res.changes : 0
}

function updateRecurringTemplateCore(
  db: SQLiteDatabase,
  parentId: string,
  patch: RecurringTemplatePatchDTO,
): TaskDTO {
  const existing = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(parentId) as TaskRow | undefined
  if (!existing) throw new Error(`task not found: ${parentId}`)
  if (existing.parent_recurring_id !== null) throw new Error('cannot edit-series on a derived row')
  if (existing.repeat_rule === null || existing.repeat_rule.trim().length === 0)
    throw new Error('task is not a recurrence template')

  const merged: CreateTaskInputDTO & { id: string } = {
    id: parentId,
    title: patch.title ?? existing.title,
    startsAt: patch.startsAt ?? existing.starts_at,
    durationMin: patch.durationMin ?? existing.duration_min,
    category:
      (patch.category === undefined ? existing.category : patch.category) ?? undefined,
    priority: patch.priority ?? existing.priority,
    workMin: patch.workMin ?? existing.work_min,
    shortBreakMin: patch.shortBreakMin ?? existing.short_break_min,
    longBreakMin: patch.longBreakMin ?? existing.long_break_min,
    pomodorosUntilLong: patch.pomodorosUntilLong ?? existing.pomodoros_until_long,
    repeatRule: patch.repeatRule === undefined ? existing.repeat_rule : patch.repeatRule,
  }
  return upsertTask(db, merged)
}

export function updateTemplate(
  db: SQLiteDatabase,
  parentId: string,
  patch: RecurringTemplatePatchDTO,
): TaskDTO {
  return updateRecurringTemplateCore(db, parentId, patch)
}

export function editRecurringSeries(
  db: SQLiteDatabase,
  parentId: string,
  patch: RecurringTemplatePatchDTO,
): TaskDTO {
  const tx = db.transaction(() => {
    const next = updateRecurringTemplateCore(db, parentId, patch)
    deleteUnstartedFutureChildren(db, parentId, Date.now())
    return next
  })
  return tx()
}

export function listUpcomingDue(db: SQLiteDatabase, beforeMs: number): TaskDTO[] {
  const rows = db
    .prepare(
      `
      SELECT * FROM tasks
      WHERE status = 'upcoming'
        AND starts_at <= ?
        AND (
          parent_recurring_id IS NOT NULL
          OR repeat_rule IS NULL
          OR TRIM(repeat_rule) = ''
        )
      ORDER BY starts_at ASC
    `,
    )
    .all(beforeMs) as TaskRow[]
  return rows.map(rowToDto)
}

export function listCalendarRange(db: SQLiteDatabase, fromMs: number, toMs: number): TaskDTO[] {
  const rows = db
    .prepare(
      `
      SELECT * FROM tasks
      WHERE starts_at >= ? AND starts_at < ?
      ORDER BY starts_at ASC
    `,
    )
    .all(fromMs, toMs) as TaskRow[]
  return rows.map(rowToDto)
}
