import { ipcMain } from 'electron'
import { z } from 'zod'

import type { SQLiteDatabase } from '../db/sqlite'
import { getTask, listCalendarRange, updateTask } from '../db/repositories/tasks'
import { IPC_CHANNELS } from './channels'

const rangePayload = z.object({ fromMs: z.number(), toMs: z.number() })

const reschedulePayload = z.object({ taskId: z.string().uuid(), startsAtMs: z.number().int() })

export function registerCalendarHandlers(dep: { getDb: () => SQLiteDatabase }): void {
  ipcMain.handle(IPC_CHANNELS.invoke.calendar.range, (_e, payload: unknown): unknown => {
    const { fromMs, toMs } = rangePayload.parse(payload)
    return listCalendarRange(dep.getDb(), fromMs, toMs).map((t) => ({
      id: t.id,
      title: t.title,
      startsAt: t.startsAt,
      endsAt: t.startsAt + t.durationMin * 60_000,
      status: t.status,
      parentRecurringId: t.parentRecurringId,
      repeatRule: t.repeatRule,
    }))
  })

  ipcMain.handle(IPC_CHANNELS.invoke.calendar.reschedule, (_e, payload: unknown): unknown => {
    const p = reschedulePayload.parse(payload)
    const existing = getTask(dep.getDb(), p.taskId)
    if (!existing) throw new Error('task missing')
    return updateTask(dep.getDb(), { id: p.taskId, startsAt: p.startsAtMs })
  })
}
