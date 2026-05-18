import path from 'node:path'

import { BrowserWindow, Notification, app, dialog, ipcMain, shell } from 'electron'
import { z } from 'zod'

import { configureAutoLaunch } from '../autoStart'
import { backupNowManual } from '../db/backup'
import type { SQLiteDatabase } from '../db/sqlite'
import { updateSettingsBlob } from '../db/repositories/settings'

import { IPC_CHANNELS } from './channels'

const fileFilterSchema = z.object({
  name: z.string(),
  extensions: z.array(z.string()),
})

const openDialogSchema = z
  .object({
    filters: z.array(fileFilterSchema).optional(),
  })
  .strict()

const saveDialogSchema = z
  .object({
    defaultPath: z.string().optional(),
    filters: z.array(fileFilterSchema).optional(),
  })
  .strict()

export function registerSystemHandlers(getDb: () => SQLiteDatabase): void {
  ipcMain.handle(IPC_CHANNELS.invoke.system.backupNow, (): unknown => backupNowManual())

  ipcMain.handle(IPC_CHANNELS.invoke.system.sendTestNotification, (): { ok: boolean; error?: string } => {
    if (!Notification.isSupported()) {
      return { ok: false, error: 'Notifications unsupported on this desktop session.' }
    }
    try {
      const ping = new Notification({
        title: 'DisciplineOS',
        body: 'Notifications path is reachable.',
      })
      ping.show()
      return { ok: true }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'notification failed'
      return { ok: false, error: message }
    }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.system.setAutoStart, (_evt, payload: unknown): { ok: boolean } => {
    const parsed = z.object({ enabled: z.boolean() }).parse(payload)
    updateSettingsBlob(getDb(), { autoStartEnabled: parsed.enabled })
    void configureAutoLaunch(parsed.enabled)
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.system.openLogFolder, (): unknown => {
    const logsDir = path.join(app.getPath('userData'), 'logs')

    void shell.openPath(logsDir)

    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.system.showOpenDialog, (_evt, payload: unknown): string | null => {
    const opts = openDialogSchema.parse(payload ?? {})
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().at(0)
    const filters = opts.filters !== undefined && opts.filters.length > 0 ? [...opts.filters] : undefined
    const dialogOpts: import('electron').OpenDialogSyncOptions = {
      properties: ['openFile'],
      ...(filters !== undefined ? { filters } : {}),
    }
    const chosen =
      win === undefined
        ? dialog.showOpenDialogSync(dialogOpts)
        : dialog.showOpenDialogSync(win, dialogOpts)
    const firstPath = chosen?.at(0)
    if (chosen === undefined || chosen.length === 0 || firstPath === undefined) {
      return null
    }
    return firstPath
  })

  ipcMain.handle(
    IPC_CHANNELS.invoke.system.showSaveDialog,
    async (_evt, payload: unknown): Promise<string | null> => {
      const opts = saveDialogSchema.parse(payload ?? {})
      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().at(0)
      const filters = opts.filters !== undefined && opts.filters.length > 0 ? [...opts.filters] : undefined
      const picked =
        win === undefined
          ? await dialog.showSaveDialog({
              defaultPath: opts.defaultPath,
              ...(filters !== undefined ? { filters } : {}),
            })
          : await dialog.showSaveDialog(win, {
              defaultPath: opts.defaultPath,
              ...(filters !== undefined ? { filters } : {}),
            })
      if (picked.canceled) {
        return null
      }
      const target = picked.filePath
      if (!target) {
        return null
      }
      return target
    },
  )
}
