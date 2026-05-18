import { ipcMain } from 'electron'
import { z } from 'zod'

import {
  openReflectionPayloadSchema,
  submitReflectionPayloadSchema,
} from '../../shared/schemas/session.schema'

import type { SQLiteDatabase } from '../db/sqlite'
import { getSession as getSessionRow, updateSession, getActiveInProgressSessions } from '../db/repositories/sessions'

import type { Scheduler } from '../scheduler/scheduler'

import { IPC_CHANNELS } from './channels'

const crashResolvePayload = z.object({
  mode: z.enum(['resume', 'discard']),
  sessionIds: z.array(z.string().uuid()),
})

export type SessionSvc = {
  getDb: () => SQLiteDatabase
  scheduler: Scheduler
}

export function registerSessionHandlers(dep: SessionSvc): void {
  ipcMain.handle(
    IPC_CHANNELS.invoke.session.getActiveSession,
    (): unknown => dep.scheduler.getActiveSessionRow(),
  )

  ipcMain.handle(IPC_CHANNELS.invoke.session.pauseTimer, (): void => {
    dep.scheduler.pauseTimer()


  })

  ipcMain.handle(IPC_CHANNELS.invoke.session.resumeTimer, (): void => {


    dep.scheduler.resumeTimer()


  })

  ipcMain.handle(IPC_CHANNELS.invoke.session.skipPhase, (): void => {


    dep.scheduler.skipPhase()


  })

  ipcMain.handle(IPC_CHANNELS.invoke.session.stopSession, (): void => {


    dep.scheduler.stopSession()


  })

  ipcMain.handle(IPC_CHANNELS.invoke.session.openReflection, (_e, payload: unknown): void => {
    const data = openReflectionPayloadSchema.parse(payload)
    if (data.mode === 'fromNotification') {
      const db = dep.getDb()
      const session = getSessionRow(db, data.sessionId)
      if (!session) {


        return




      }



      dep.scheduler.openReflectionPulse(data.sessionId, session.taskId)



      return




    }



    if (!data.sessionId || !data.taskId) return



    dep.scheduler.openReflectionPulse(data.sessionId, data.taskId)



  })

  ipcMain.handle(IPC_CHANNELS.invoke.session.submitReflection, (_e, payload: unknown): void => {


    const data = submitReflectionPayloadSchema.parse(payload)


    const row = getSessionRow(dep.getDb(), data.sessionId)


    if (!row) {


      return




    }




    dep.scheduler.submitReflection({
      sessionId: data.sessionId,


      taskId: row.taskId,





      body: data.body,

    })
  })


  ipcMain.handle(IPC_CHANNELS.invoke.crashRecovery.list, (): unknown => ({
    sessions: getActiveInProgressSessions(dep.getDb()).map((s) => ({
      id: s.id,
      taskId: s.taskId,
      startedAt: s.startedAt,
      kind: s.kind,
    })),
  }))

  ipcMain.handle(IPC_CHANNELS.invoke.crashRecovery.resolve, (_e, payload: unknown): void => {
    const data = crashResolvePayload.parse(payload)



    const db = dep.getDb()





    if (data.mode !== 'discard') {


      return




    }



    const now = Date.now()





    for (const id of data.sessionIds) {

      updateSession(db, id, { endedAt: now, status: 'cancelled' })


    }
  })

}
