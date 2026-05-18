import { ipcMain } from 'electron'
import { z } from 'zod'

import { createTaskInputSchema, updateTaskInputSchema } from '../../shared/schemas/task.schema'

import { IPC_CHANNELS } from './channels'

import {
  upsertTask,
  updateTask,
  deleteTask,
  listTodayTasks,
  editRecurringSeries,
} from '../db/repositories/tasks'

import type { SQLiteDatabase } from '../db/sqlite'

const idPayload = z.string().uuid()

const editSeriesPayload = z.object({
  parentId: z.string().uuid(),
  patch: createTaskInputSchema.partial(),
})

function localDayBoundsMs(nowMs: number): { startMs: number; endMs: number } {
  const anchor = new Date(nowMs)
  anchor.setHours(0, 0, 0, 0)
  const startMs = anchor.getTime()
  const endMs = startMs + 24 * 60 * 60_000
  return { startMs, endMs }
}

export type Services = {
  getDb: () => SQLiteDatabase
}

export function registerTaskHandlers(dep: Services): void {
  ipcMain.handle(IPC_CHANNELS.invoke.task.listToday, (): unknown => {

    const { startMs, endMs } = localDayBoundsMs(Date.now())




    return listTodayTasks(dep.getDb(), startMs, endMs)




  })



  ipcMain.handle(IPC_CHANNELS.invoke.task.create, (_evt, payload: unknown): unknown => {


    const input = createTaskInputSchema.parse(payload)


    return upsertTask(dep.getDb(), input)


  })






  ipcMain.handle(IPC_CHANNELS.invoke.task.update, (_evt, payload: unknown): unknown => {


    const input = updateTaskInputSchema.parse(payload)


    return updateTask(dep.getDb(), input)


  })




  ipcMain.handle(IPC_CHANNELS.invoke.task.editSeries, (_evt, payload: unknown): unknown => {
    const p = editSeriesPayload.parse(payload)
    return editRecurringSeries(dep.getDb(), p.parentId, p.patch)
  })



  ipcMain.handle(IPC_CHANNELS.invoke.task.remove, (_evt, payload: unknown): void => {


    deleteTask(dep.getDb(), idPayload.parse(payload))


  })

}
