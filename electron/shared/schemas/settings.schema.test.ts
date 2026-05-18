import { describe, expect, it } from 'vitest'

import {
  pomodoroConfigSchema,
  settingsSchema,
  settingsPatchSchema,
} from './settings.schema'

describe('pomodoroConfigSchema', () => {
  it('accepts standard pomodoro timings', () => {
    const v = pomodoroConfigSchema.parse({
      workMin: 25,
      shortBreakMin: 5,
      longBreakMin: 15,
      pomodorosUntilLong: 4,
    })
    expect(v.pomodorosUntilLong).toBe(4)
  })

  it('rejects zero workMin', () => {
    expect(() =>
      pomodoroConfigSchema.parse({
        workMin: 0,
        shortBreakMin: 5,
        longBreakMin: 15,
        pomodorosUntilLong: 4,
      }),
    ).toThrow()
  })

  it('allows shortBreakMin zero for edge configuration', () => {
    const v = pomodoroConfigSchema.parse({
      workMin: 1,
      shortBreakMin: 0,
      longBreakMin: 0,
      pomodorosUntilLong: 1,
    })
    expect(v.shortBreakMin).toBe(0)
  })
})

describe('settingsSchema', () => {
  const base = {
    schemaVersion: 1,
    theme: 'system' as const,
    onboardingCompleted: true,
    minimizeToTray: false,
    globalHotkeys: { toggleTimer: null, quickAddTask: null },
    updater: { autoCheck: true },
    autoStartEnabled: false,
    timezone: 'UTC',
    onboardingStep: 7,
    deviceId: null,
    syncEndpoint: null,
    syncToken: null,
    syncEnabled: false,
    syncProvider: 'none' as const,
    syncSupabaseUrl: null,
    syncSupabaseAnonKey: null,
    defaultPomodoroPreset: 'classic' as const,
    customPomodoro: null,
  }

  it('parses a full settings blob', () => {
    const v = settingsSchema.parse(base)
    expect(v.syncProvider).toBe('none')
  })

  it('rejects onboardingStep > 7', () => {
    expect(() =>
      settingsSchema.parse({
        ...base,
        onboardingStep: 99,
      }),
    ).toThrow()
  })

  it('accepts partial patch for hotkeys only', () => {
    const p = settingsPatchSchema.parse({
      globalHotkeys: { toggleTimer: 'Alt+T' },
    })
    expect(p.globalHotkeys?.toggleTimer).toBe('Alt+T')
  })
})
