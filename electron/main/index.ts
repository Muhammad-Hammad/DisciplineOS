import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

import windowStateKeeper from 'electron-window-state'
import { BrowserWindow, app } from 'electron'

import type { NavigatePayload } from '../shared/api'
import { broadcastRenderer, setMainWindow } from './context'
import { nightlyBackupCron } from './db/backup'
import { openDatabase } from './db/connection'
import { runMigrations } from './db/migrate'
import { getActiveInProgressSessions } from './db/repositories/sessions'
import { ensureDefaultSettings } from './db/repositories/settings'
import { initIdlePresenceSampler } from './idle/idleMonitor'
import { registerAll } from './ipc/register'
import { log } from './logger'
import { scheduleWeeklyRecap } from './recap/weeklyRecap'
import { Scheduler } from './scheduler/scheduler'
import { startPeriodicSync } from './sync/syncInterval'
import { attachTray } from './tray/tray'

const __dirnameMain = path.dirname(fileURLToPath(import.meta.url))

process.env.APP_ROOT = path.join(__dirnameMain, '../..')

const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')
const devServerUrl = process.env['VITE_DEV_SERVER_URL']

process.env.VITE_PUBLIC = devServerUrl
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST

let mainWindow: BrowserWindow | null = null

if (process.platform === 'win32' && os.release().startsWith('6.1')) {
  app.disableHardwareAcceleration()
}

if (process.platform === 'win32') {
  app.setAppUserModelId('com.disciplineos.app')
}

const singleInstanceLocked = app.requestSingleInstanceLock()
if (!singleInstanceLocked) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.on('web-contents-created', (_, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  })

  void app.whenReady().then(() => {
    void bootstrap()
  })
}

const preloadPath = path.join(__dirnameMain, '../preload/index.mjs')

async function bootstrap(): Promise<void> {
  const db = openDatabase()
  runMigrations(db)
  ensureDefaultSettings(db)

  const scheduler = new Scheduler({
    getDb: () => db,
  })

  registerAll({
    getDb: () => db,
    scheduler,
  })

  scheduler.start()

  nightlyBackupCron()
  scheduleWeeklyRecap({ getDb: () => db })
  initIdlePresenceSampler({ getDb: () => db })

  startPeriodicSync(() => db)

  const winState = windowStateKeeper({
    defaultWidth: 1200,
    defaultHeight: 800,
    file: path.join(app.getPath('userData'), 'window-state.json'),
  })

  const win = new BrowserWindow({
    x: winState.x,
    y: winState.y,
    width: winState.width,
    height: winState.height,
    show: false,
    title: 'DisciplineOS',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      spellcheck: false,
    },
  })

  mainWindow = win
  winState.manage(win)

  win.once('ready-to-show', () => {
    win.show()
  })

  setMainWindow(win)

  const appRoot = process.env.APP_ROOT
  if (typeof appRoot !== 'string' || appRoot.length === 0) {
    log.error('APP_ROOT was not initialised')
    throw new Error('APP_ROOT unset')
  }

  attachTray({
    appRoot,
    scheduler,
    getDb: () => db,
    revealWindow: () => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      mainWindow.show()
      mainWindow.focus()
    },
  })

  win.webContents.once('did-finish-load', () => {


    const pending = getActiveInProgressSessions(db)


    const cfgSnapshot = ensureDefaultSettings(db)



    if (pending.length > 0) {


      broadcastRenderer('crashRecoveryPrompt', {


        sessions: pending.map((s) => ({


          id: s.id,


          taskId: s.taskId,


          startedAt: s.startedAt,


          kind: s.kind,


        })),


      })


    }



    if (!cfgSnapshot.onboardingCompleted) {


      const nav: NavigatePayload = { path: '/onboarding' }


      broadcastRenderer('navigate', nav)


    }


  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  win.webContents.on('will-navigate', (event, navigationUrl) => {
    const devKnown = typeof devServerUrl === 'string'
    const localDevAllowed = Boolean(devKnown && devServerUrl && navigationUrl.startsWith(devServerUrl))

    const fileAllowed = navigationUrl.startsWith('file:')

    if (!localDevAllowed && !fileAllowed) {
      event.preventDefault()
    }
  })

  win.on('close', (evt) => {
    const prefs = ensureDefaultSettings(db)

    const shouldHideToTray = prefs.minimizeToTray && process.platform !== 'darwin'
    if (!shouldHideToTray) return
    evt.preventDefault()
    win.hide()
  })

  try {
    if (typeof devServerUrl === 'string') {
      await win.loadURL(devServerUrl)
      win.webContents.openDevTools({ mode: 'detach' })
    } else {
      await win.loadFile(path.join(RENDERER_DIST, 'index.html'))
    }
  } catch (err) {
    log.error('Failed to load renderer', err)
  }

  win.on('closed', () => {
    mainWindow = null
    setMainWindow(null)
  })
}

app.on('window-all-closed', (): void => {
  //
})

app.on('activate', (): void => {
  const candidate = BrowserWindow.getAllWindows().at(0)
  if (candidate === undefined || candidate.isDestroyed()) {
    log.warn('Activate called without live window')
    return
  }
  candidate.show()
  candidate.focus()
})
