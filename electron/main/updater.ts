import { app, Notification } from 'electron'
import { autoUpdater } from 'electron-updater'
import electronLog from 'electron-log'

import type { SQLiteDatabase } from './db/sqlite'
import { ensureDefaultSettings } from './db/repositories/settings'

import { broadcastRenderer } from './context'
import { log } from './logger'

let signalsBound = false
let feedConfigured = false

function attachSignals(): void {
  if (signalsBound) return
  signalsBound = true

  autoUpdater.on('update-downloaded', (): void => {
    broadcastRenderer('updater', { downloaded: true, error: null })

    if (!Notification.isSupported()) {
      log.warn('Notifications unavailable — user must restart manually after download.')
      return
    }

    try {
      const note = new Notification({
        title: 'DisciplineOS update ready',
        body: 'Click this notification or use Settings to restart and install.',
      })
      note.on('click', (): void => {
        try {
          autoUpdater.quitAndInstall(false, true)
        } catch (err: unknown) {
          log.error('quitAndInstall failed', err)
        }
      })
      note.show()
    } catch (err: unknown) {
      log.warn('Could not spawn update-ready notification.', err)
    }
  })

  autoUpdater.on('error', (err: Error): void => {
    broadcastRenderer('updater', { downloaded: false, error: err.message })
  })
}

function tryConfigureFeed(): void {
  const ghOwnerRaw = process.env['GITHUB_UPDATER_OWNER']
  const ghRepoRaw = process.env['GITHUB_UPDATER_REPO']
  const ghOwner =
    ghOwnerRaw !== undefined && ghOwnerRaw.trim().length > 0 ? ghOwnerRaw.trim() : undefined
  const ghRepo =
    ghRepoRaw !== undefined && ghRepoRaw.trim().length > 0 ? ghRepoRaw.trim() : undefined

  if (ghOwner !== undefined && ghRepo !== undefined) {
    autoUpdater.setFeedURL({ provider: 'github', owner: ghOwner, repo: ghRepo })
    log.info(`electron-updater pinned to github:${ghOwner}/${ghRepo}`)
    feedConfigured = true
    return
  }

  const genericRaw = process.env['UPDATER_FEED_URL']
  const genericUrl =
    genericRaw !== undefined && genericRaw.trim().length > 0 ? genericRaw.trim() : undefined
  if (genericUrl !== undefined) {
    autoUpdater.setFeedURL({ provider: 'generic', channel: 'latest', url: genericUrl })
    log.info(`electron-updater pinned to generic:${genericUrl}`)
    feedConfigured = true
    return
  }

  feedConfigured = false
}

/** Auto checks respect `settings.updater.autoCheck`; manual IPC always probes when packaged. */
export function attachPeriodicUpdater(getDb: () => SQLiteDatabase): void {
  autoUpdater.logger = electronLog
  attachSignals()
  tryConfigureFeed()

  if (!app.isPackaged) {
    log.debug('electron-updater skipped in unpacked dev builds')
    return
  }

  function tick(): void {
    if (!feedConfigured) return
    const prefs = ensureDefaultSettings(getDb())
    if (!prefs.updater.autoCheck) return
    void autoUpdater.checkForUpdatesAndNotify()
  }

  tick()
  const h = setInterval(tick, 86_400_000)
  if (typeof h.unref === 'function') {
    h.unref()
  }
}

export function checkForUpdatesManual(): void {
  if (!app.isPackaged) {
    log.debug('Manual updater probe ignored outside packaged build')
    return
  }

  attachSignals()
  tryConfigureFeed()
  if (!feedConfigured) {
    log.warn('Cannot check updates manually without feed metadata.')
    return
  }

  void autoUpdater.checkForUpdatesAndNotify()
}
