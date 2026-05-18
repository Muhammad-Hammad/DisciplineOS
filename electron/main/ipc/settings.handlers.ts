import { ipcMain } from 'electron'

import {
  settingsPatchSchema,
  type SettingsDTO,
} from '../../shared/schemas/settings.schema'

import { ensureDefaultSettings, updateSettingsBlob } from '../db/repositories/settings'

import type { SQLiteDatabase } from '../db/sqlite'
import { IPC_CHANNELS } from './channels'

export function registerSettingsHandlers(dep: {
  getDb: () => SQLiteDatabase
  onApplied?: (next: SettingsDTO) => void
}): void {
  ipcMain.handle(IPC_CHANNELS.invoke.settings.get, (): unknown =>
    ensureDefaultSettings(dep.getDb()),
  )

  ipcMain.handle(IPC_CHANNELS.invoke.settings.update, (_evt, payload: unknown): unknown => {
    const patch = settingsPatchSchema.parse(payload)
    const merged = updateSettingsBlob(dep.getDb(), patch)
    dep.onApplied?.(merged)
    return merged
  })
}
