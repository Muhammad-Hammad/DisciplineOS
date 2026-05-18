import crypto from 'node:crypto'

import type { SQLiteDatabase } from '../sqlite'

import { settingsPatchSchema, settingsSchema, type SettingsDTO } from '../../../shared/schemas/settings.schema'

const SETTINGS_ROW_KEY = 'app.settings.v1'

export function defaultSettings(): SettingsDTO {
  return settingsSchema.parse({
    schemaVersion: 5,
    theme: 'system',
    onboardingCompleted: false,
    minimizeToTray: true,
    globalHotkeys: { toggleTimer: null, quickAddTask: null },
    updater: { autoCheck: true },
    autoStartEnabled: false,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    onboardingStep: 0,
    deviceId: null,
    syncEndpoint: null,
    syncToken: null,
    syncEnabled: false,
    syncProvider: 'none',
    syncSupabaseUrl: null,
    syncSupabaseAnonKey: null,
    defaultPomodoroPreset: 'classic',
    customPomodoro: null,
  })
}

function hydrateSettings(candidate: unknown): SettingsDTO {
  const base = defaultSettings()
  if (candidate === undefined || typeof candidate !== 'object' || candidate === null) {
    return base
  }
  const raw = candidate as Record<string, unknown>
  const ghRaw = raw['globalHotkeys']
  const gh =
    typeof ghRaw === 'object' && ghRaw !== null ? (ghRaw as Record<string, unknown>) : {}
  const updRaw = raw['updater']
  const upd = typeof updRaw === 'object' && updRaw !== null ? (updRaw as Record<string, unknown>) : {}
  try {
    return settingsSchema.parse({
      ...base,
      ...raw,
      syncEnabled:
        typeof raw['syncEnabled'] === 'boolean' ? raw['syncEnabled'] : base.syncEnabled,
      syncProvider:
        raw['syncProvider'] === 'supabase' ||
        raw['syncProvider'] === 'rest' ||
        raw['syncProvider'] === 'none'
          ? raw['syncProvider']
          : base.syncProvider,
      syncSupabaseUrl:
        typeof raw['syncSupabaseUrl'] === 'string' || raw['syncSupabaseUrl'] === null
          ? raw['syncSupabaseUrl']
          : base.syncSupabaseUrl,
      syncSupabaseAnonKey:
        typeof raw['syncSupabaseAnonKey'] === 'string' || raw['syncSupabaseAnonKey'] === null
          ? raw['syncSupabaseAnonKey']
          : base.syncSupabaseAnonKey,
      globalHotkeys: { ...base.globalHotkeys, ...gh },
      updater: { ...base.updater, ...upd },
    })
  } catch {
    return base
  }
}

function persistSettingsBlob(db: SQLiteDatabase, value: SettingsDTO): void {
  db.prepare(
    `INSERT INTO settings_kv(key, value) VALUES(?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(SETTINGS_ROW_KEY, JSON.stringify(value))
}

export function ensureDefaultSettings(db: SQLiteDatabase): SettingsDTO {
  const row = db
    .prepare(`SELECT value FROM settings_kv WHERE key = ?`)
    .get(SETTINGS_ROW_KEY) as { value: string } | undefined
  if (!row) {
    const fresh = provisionDeviceId(settingsSchema.parse(defaultSettings()))
    persistSettingsBlob(db, fresh)
    return fresh
  }
  let parsedUnknown: unknown
  try {
    parsedUnknown = JSON.parse(row.value)
  } catch {
    const fresh = provisionDeviceId(settingsSchema.parse(defaultSettings()))
    persistSettingsBlob(db, fresh)
    return fresh
  }
  const hydrated = hydrateSettings(parsedUnknown)
  const withDevice = provisionDeviceId(hydrated)
  persistSettingsBlob(db, withDevice)
  return withDevice
}

function provisionDeviceId(input: SettingsDTO): SettingsDTO {
  if (input.deviceId !== null && input.deviceId.trim().length > 0) return input
  return settingsSchema.parse({ ...input, deviceId: crypto.randomUUID() })
}

/** Stable authoring device UUID for synced rows — provisioned alongside settings hydration. */
export function getStableDeviceId(db: SQLiteDatabase): string {
  let s = ensureDefaultSettings(db)
  if (s.deviceId !== null && s.deviceId.trim().length > 0) return s.deviceId
  const id = crypto.randomUUID()
  s = updateSettingsBlob(db, { deviceId: id })
  const next = s.deviceId
  if (next !== null && next.trim().length > 0) return next
  return id
}

export function updateSettingsBlob(db: SQLiteDatabase, patch: unknown): SettingsDTO {
  const cur = ensureDefaultSettings(db)
  const validatedPatch = settingsPatchSchema.parse(patch)
  const merged = settingsSchema.parse({
    ...cur,
    ...validatedPatch,
    globalHotkeys:
      validatedPatch.globalHotkeys === undefined
        ? cur.globalHotkeys
        : { ...cur.globalHotkeys, ...validatedPatch.globalHotkeys },
    updater:
      validatedPatch.updater === undefined
        ? cur.updater
        : { ...cur.updater, ...validatedPatch.updater },
    customPomodoro:
      validatedPatch.customPomodoro === undefined ? cur.customPomodoro : validatedPatch.customPomodoro,
  })
  persistSettingsBlob(db, merged)
  return merged
}

export function ingestRawSettingsJson(db: SQLiteDatabase, jsonText: string): SettingsDTO {
  const merged = hydrateSettings(JSON.parse(jsonText) as unknown)
  persistSettingsBlob(db, merged)
  return merged
}
