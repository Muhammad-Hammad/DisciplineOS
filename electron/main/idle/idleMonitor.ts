import { powerMonitor } from 'electron'

import type { SQLiteDatabase } from '../db/sqlite'

import { insertPresence } from '../db/repositories/presence'
import { log } from '../logger'

export function initIdlePresenceSampler(deps: { getDb: () => SQLiteDatabase }): void {
  setInterval(() => {
    try {
      const idle = powerMonitor.getSystemIdleTime()
      insertPresence(deps.getDb(), Date.now(), idle)
    } catch (err) {
      log.warn('presence sample unavailable', err)
    }
  }, 60_000)
}
