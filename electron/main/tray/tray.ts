import path from 'node:path'

import { Tray, app, nativeImage } from 'electron'

import type { SQLiteDatabase } from '../db/sqlite'
import type { Scheduler } from '../scheduler/scheduler'

import { log } from '../logger'

import { buildTrayMenu } from './trayMenu'

export function attachTray(opts: {
  appRoot: string
  scheduler: Scheduler
  getDb: () => SQLiteDatabase
  revealWindow: () => void
}): Tray {
  const resolveIcon = (): Electron.NativeImage => {
    const snap = opts.scheduler.snapshotTimer()
    const png =
      snap.meta.tray === 'running'
        ? path.join(opts.appRoot, 'resources/icons/tray-running.png')
        : path.join(opts.appRoot, 'resources/icons/tray-idle.png')
    const ni = nativeImage.createFromPath(png)
    if (ni.isEmpty()) log.warn(`Tray PNG missing: ${png}`)
    return ni.isEmpty() ? nativeImage.createEmpty() : ni
  }

  const tray = new Tray(resolveIcon())

  const redraw = (): void => {
    try {
      tray.setImage(resolveIcon())
      tray.setToolTip(opts.scheduler.snapshotTimer().meta.tooltip.slice(0, 124))
      tray.setContextMenu(
        buildTrayMenu({
          getDb: opts.getDb,
          scheduler: opts.scheduler,
          revealWindow: opts.revealWindow,
          quit: () => app.quit(),
        }),
      )
    } catch (err) {
      log.error('Tray refresh failed', err)
    }
  }

  redraw()
  setInterval(redraw, 30_000)
  tray.on('click', opts.revealWindow)
  tray.setIgnoreDoubleClickEvents(true)

  log.info('Tray initialized')
  return tray
}
