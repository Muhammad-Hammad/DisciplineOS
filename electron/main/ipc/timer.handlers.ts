import { ipcMain } from 'electron'

import { IPC_CHANNELS } from './channels'

import type { Scheduler } from '../scheduler/scheduler'

export function registerTimerHandlers(dep: { scheduler: Scheduler }): void {
  ipcMain.handle(
    IPC_CHANNELS.invoke.timer.getState,
    (): unknown => dep.scheduler.snapshotTimer(),
  )
}
