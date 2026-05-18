import { ensureDefaultSettings } from '../db/repositories/settings'

import type { SQLiteDatabase } from '../db/sqlite'

import { log } from '../logger'

import { runSync } from './engine'

import { createSyncAdapter } from './syncFactory'

/** Background sync cadence — every five minutes while the app stays open. */
export function startPeriodicSync(getDb: () => SQLiteDatabase): NodeJS.Timeout {
  const h = setInterval((): void => {
    try {
      const db = getDb()
      const cfg = ensureDefaultSettings(db)
      if (!cfg.syncEnabled || cfg.syncProvider === 'none') return
      const adapter = createSyncAdapter(cfg)
      if (adapter === null) return
      void runSync(adapter, db).catch((err: unknown) => {
        log.warn('[sync] periodic run failed', err)
      })
    } catch (err: unknown) {
      log.warn('[sync] periodic hook aborted', err)
    }
  }, 5 * 60 * 1000)
  if (typeof h.unref === 'function') {
    h.unref()
  }
  return h
}
