import { globalShortcut } from 'electron'

import type { NavigatePayload } from '../../shared/api'
import type { SettingsDTO } from '../../shared/schemas/settings.schema'
import { broadcastRenderer } from '../context'

import { log } from '../logger'
import type { Scheduler } from '../scheduler/scheduler'

export type HotkeyProbeResult = {
  ok: boolean
  error: string | null
}

/** Ephemeral Electron registration check — unregister before returning so installers can reinstall. */
export function probeAccelerator(accel: string): HotkeyProbeResult {
  const label = accel.trim()
  if (label.length === 0) return { ok: false, error: 'Empty accelerator' }
  const ok = globalShortcut.register(label, (): void => {
    /* probe registration only */
  })
  if (!ok) return { ok: false, error: 'Could not reserve accelerator at OS level (conflict?)' }
  globalShortcut.unregister(label)
  return { ok: true, error: null }
}

export function bindGlobalShortcuts(dep: { scheduler: Scheduler; settings: SettingsDTO }): void {
  globalShortcut.unregisterAll()

  const toggle = dep.settings.globalHotkeys.toggleTimer
  if (toggle !== null && toggle.trim().length > 0) {
    const registered = globalShortcut.register(toggle, () => dep.scheduler.togglePauseResume())
    if (!registered) log.warn(`Failed to bind toggle accelerator: ${toggle}`)
  }

  const quick = dep.settings.globalHotkeys.quickAddTask
  if (quick !== null && quick.trim().length > 0) {
    const payload: NavigatePayload = { path: '/add' }
    const registered = globalShortcut.register(quick, (): void => {
      broadcastRenderer('navigate', payload)
    })
    if (!registered) log.warn(`Failed to bind quick-add accelerator: ${quick}`)
  }

  log.info('Global shortcuts rebound from persisted settings.')
}
