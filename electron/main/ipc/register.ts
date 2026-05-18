import { readFileSync } from 'node:fs'

import { BrowserWindow, Notification, dialog, globalShortcut, ipcMain } from 'electron'
import { z } from 'zod'

import type { NavigatePayload } from '../../shared/api'
import type { SQLiteDatabase } from "../db/sqlite"
import type { Scheduler } from "../scheduler/scheduler"

import { probeAccelerator, bindGlobalShortcuts } from '../hotkeys/bindGlobalShortcuts'
import { configureAutoLaunch } from '../autoStart'
import { attachPeriodicUpdater, checkForUpdatesManual } from '../updater'

import { broadcastRenderer } from '../context'

import { dryRunJsonEnvelope, ingestJsonFromText } from '../importers/json.importer'
import { dryRunMarkdownDraft, ingestMarkdownTasks } from '../importers/markdown.importer'


import { ensureDefaultSettings, updateSettingsBlob } from "../db/repositories/settings"
import { getWeeklyRecap, listWeeklyRecaps } from '../db/repositories/recaps'
import { upsertTask } from "../db/repositories/tasks"

import { IPC_CHANNELS } from "./channels"

import { registerAnalyticsHandlers } from "./analytics.handlers"
import { registerCalendarHandlers } from "./calendar.handlers"
import { registerSessionHandlers } from "./session.handlers"
import { registerSettingsHandlers } from "./settings.handlers"
import { registerSystemHandlers } from "./system.handlers"
import { registerTaskHandlers } from "./task.handlers"
import { registerTimerHandlers } from "./timer.handlers"
import { registerSyncHandlers } from './sync.handlers'

const advanceSchema = z.object({ nextStep: z.number().int().min(0).max(7) })

const recapWeekKeyParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export type MainServices = {
  readonly getDb: () => SQLiteDatabase
  scheduler: Scheduler
}

export function registerAll(svc: MainServices): void {
  registerTaskHandlers({ getDb: svc.getDb })
  registerSessionHandlers({ getDb: svc.getDb, scheduler: svc.scheduler })
  registerSettingsHandlers({
    getDb: svc.getDb,
    onApplied: (next): void => {
      bindGlobalShortcuts({ scheduler: svc.scheduler, settings: next })
      void configureAutoLaunch(next.autoStartEnabled)
    },
  })
  registerAnalyticsHandlers({ getDb: svc.getDb })
  registerCalendarHandlers({ getDb: svc.getDb })
  registerTimerHandlers({ scheduler: svc.scheduler })
  registerSyncHandlers({ getDb: svc.getDb })
  registerSystemHandlers(svc.getDb)

  ipcMain.handle(IPC_CHANNELS.invoke.onboarding.getState, (): unknown => {
    const cfg = ensureDefaultSettings(svc.getDb())
    return { step: cfg.onboardingStep, completed: cfg.onboardingCompleted }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.onboarding.advance, (_evt, payload: unknown): void => {
    const parsed = advanceSchema.parse(payload)
    updateSettingsBlob(svc.getDb(), { onboardingStep: parsed.nextStep })
  })

  ipcMain.handle(IPC_CHANNELS.invoke.onboarding.finish, (): void => {
    updateSettingsBlob(svc.getDb(), {
      onboardingCompleted: true,
      onboardingStep: 7,

    })

  })


  ipcMain.handle(IPC_CHANNELS.invoke.importer.pickJsonThenPreview, (): unknown => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().at(0)
    const dialogOpts: import('electron').OpenDialogSyncOptions = {
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    }
    const chosen =
      win === undefined
        ? dialog.showOpenDialogSync(dialogOpts)
        : dialog.showOpenDialogSync(win, dialogOpts)
    if (chosen === undefined || chosen.length === 0) {
      return {
        path: '',
        ok: false,
        parsed: [],
        errors: [
          {
            path: '$',
            message: 'No JSON file selected.',
            fixHint: 'Pick a file or paste JSON into the editor and run Preview envelope.',
          },
        ],
      }
    }

    const filePath = chosen[0]
    try {
      const body = readFileSync(filePath, 'utf8')
      return dryRunJsonEnvelope(body, filePath)
    } catch (err) {
      return {
        path: filePath,
        ok: false,
        parsed: [],
        errors: [
          {
            path: '$',
            message: err instanceof Error ? err.message : 'Could not read file',
            fixHint: 'Confirm the path is reachable from the Electron main process.',
          },
        ],
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.importer.previewJsonText, (_evt, payload: unknown): unknown => {
    const parsed = z.object({ text: z.string() }).parse(payload)
    return dryRunJsonEnvelope(parsed.text, '[editor]')
  })

  ipcMain.handle(IPC_CHANNELS.invoke.importer.previewMarkdown, (_evt, payload: unknown): unknown => {
    const parsed = z.object({ text: z.string() }).parse(payload)
    return dryRunMarkdownDraft(parsed.text, '[preview]')
  })

  ipcMain.handle(IPC_CHANNELS.invoke.importer.commitJson, (_evt, payload: unknown): unknown => {
    const parsed = z.object({ filePath: z.string().min(1) }).parse(payload)
    const body = readFileSync(parsed.filePath, 'utf8')
    const res = ingestJsonFromText(svc.getDb(), body)
    if (!res.ok) {
      throw new Error(res.detail)
    }
    return { ok: true, imported: res.imported }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.importer.commitJsonFromText, (_evt, payload: unknown): unknown => {
    const parsed = z.object({ text: z.string() }).parse(payload)
    const res = ingestJsonFromText(svc.getDb(), parsed.text)
    if (!res.ok) {
      throw new Error(res.detail)
    }
    return { ok: true, imported: res.imported }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.importer.commitMarkdown, (_evt, payload: unknown): unknown => {
    const parsed = z.object({ text: z.string() }).parse(payload)
    const dry = dryRunMarkdownDraft(parsed.text, '[commit]')
    if (!dry.ok) {
      const top = dry.errors[0]?.message ?? 'Markdown import blocked'
      throw new Error(top)
    }
    return { ok: true, imported: ingestMarkdownTasks(svc.getDb(), dry.parsed) }
  })
  ipcMain.handle(IPC_CHANNELS.invoke.updater.checkForUpdatesManual, (): void => {
    checkForUpdatesManual()
  })

  ipcMain.handle(IPC_CHANNELS.invoke.hotkeys.register, (_evt, accel: unknown): unknown => {
    const label = z.string().min(1).parse(accel)
    return probeAccelerator(label)
  })

  ipcMain.handle(IPC_CHANNELS.invoke.hotkeys.unregisterAll, (): void => {
    globalShortcut.unregisterAll()
  })

  ipcMain.handle(IPC_CHANNELS.invoke.demo.loadDemoData, (): unknown => {
    upsertTask(svc.getDb(), {
      title: "Demo focus sprint",
      startsAt: Date.now() + 60_000,
      durationMin: 5,
      workMin: 5,
      shortBreakMin: 1,
      longBreakMin: 15,
      priority: 3,
      category: undefined,
      repeatRule: null,
      pomodorosUntilLong: 4,
    })
    return { ok: true }
  })

  ipcMain.handle(IPC_CHANNELS.invoke.recap.get, (_evt, payload: unknown): unknown => {
    const key = recapWeekKeyParam.parse(payload)
    return getWeeklyRecap(svc.getDb(), key)
  })

  ipcMain.handle(IPC_CHANNELS.invoke.recap.list, (): unknown =>
    listWeeklyRecaps(svc.getDb(), 100),
  )

  ipcMain.handle(IPC_CHANNELS.invoke.notifications.permissionProbe, (): unknown => ({
    supported: Notification.isSupported(),
    granted: null,
  }))

  ipcMain.handle(IPC_CHANNELS.invoke.navigate.recapWeek, (_evt, weekKey: unknown): void => {
    const parsed = z.string().min(4).parse(weekKey)
    const evt: NavigatePayload = {
      path: `/recap/${parsed}`,
    }
    broadcastRenderer('navigate', evt)
  })


  const seeded = ensureDefaultSettings(svc.getDb())
  bindGlobalShortcuts({ scheduler: svc.scheduler, settings: seeded })
  void configureAutoLaunch(seeded.autoStartEnabled)

  attachPeriodicUpdater(svc.getDb)
}
