import { ipcMain } from 'electron'

import {
  syncConfigureSchema,
  syncResolvePayloadSchema,
  syncStatusSchema,
} from '../../shared/schemas/sync.schema'

import type { SQLiteDatabase } from '../db/sqlite'

import { ensureDefaultSettings, updateSettingsBlob } from '../db/repositories/settings'
import {
  countUnresolvedConflicts,
  listUnresolvedConflicts,
} from '../db/repositories/syncConflicts'

import { getSyncStateNumeric } from '../db/repositories/syncState'

import { runSync } from '../sync/engine'
import { resolveSyncConflict } from '../sync/resolveConflict'
import { createSyncAdapter } from '../sync/syncFactory'

import { IPC_CHANNELS } from './channels'

export function registerSyncHandlers(ctx: { getDb: () => SQLiteDatabase }): void {
  ipcMain.handle(IPC_CHANNELS.invoke.sync.status, (): unknown => {
    const db = ctx.getDb()
    const cfg = ensureDefaultSettings(db)
    const raw = getSyncStateNumeric(db, 'last_synced_at', 0)
    return syncStatusSchema.parse({
      enabled: cfg.syncEnabled,
      provider: cfg.syncProvider,
      lastSyncedAtMs: raw > 0 ? raw : null,
      pendingConflicts: countUnresolvedConflicts(db),
    })
  })

  ipcMain.handle(IPC_CHANNELS.invoke.sync.runNow, async (): Promise<unknown> => {
    const db = ctx.getDb()
    const cfg = ensureDefaultSettings(db)
    const adapter = createSyncAdapter(cfg)
    if (adapter === null) {
      throw new Error('Sync is disabled or not configured for the current provider.')
    }
    return await runSync(adapter, db)
  })

  ipcMain.handle(IPC_CHANNELS.invoke.sync.configure, (_evt, payload: unknown): unknown => {
    const parsed = syncConfigureSchema.parse(payload)
    const db = ctx.getDb()
    const cur = ensureDefaultSettings(db)

    return updateSettingsBlob(db, {
      syncEnabled: parsed.syncEnabled,
      syncProvider: parsed.provider,
      syncEndpoint:
        parsed.restEndpoint === undefined ? cur.syncEndpoint : parsed.restEndpoint,
      syncToken: parsed.restToken === undefined ? cur.syncToken : parsed.restToken,
      syncSupabaseUrl:
        parsed.supabaseUrl === undefined ? cur.syncSupabaseUrl : parsed.supabaseUrl,
      syncSupabaseAnonKey:
        parsed.supabaseAnonKey === undefined ? cur.syncSupabaseAnonKey : parsed.supabaseAnonKey,
    })
  })

  ipcMain.handle(IPC_CHANNELS.invoke.sync.listConflicts, (): unknown =>
    listUnresolvedConflicts(ctx.getDb()),
  )

  ipcMain.handle(IPC_CHANNELS.invoke.sync.resolveConflict, (_evt, payload: unknown): void => {
    const parsed = syncResolvePayloadSchema.parse(payload)
    resolveSyncConflict(ctx.getDb(), parsed)
  })
}
