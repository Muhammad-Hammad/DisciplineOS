import { z } from 'zod'

export const pomodoroConfigSchema = z.object({
  workMin: z.number().int().positive(),
  shortBreakMin: z.number().int().nonnegative(),
  longBreakMin: z.number().int().nonnegative(),
  pomodorosUntilLong: z.number().int().positive(),
})

export type PomodoroConfigDTO = z.infer<typeof pomodoroConfigSchema>

export const pomodoroPresetSchema = z.enum(['classic', 'deep_work', 'sprint', 'custom'])

export type PomodoroPresetIdDTO = z.infer<typeof pomodoroPresetSchema>

export const settingsSchema = z.object({
  schemaVersion: z.number().int().nonnegative(),
  theme: z.enum(['system', 'light', 'dark']),
  onboardingCompleted: z.boolean(),
  minimizeToTray: z.boolean(),
  globalHotkeys: z.object({
    toggleTimer: z.string().nullable(),
    quickAddTask: z.string().nullable(),
  }),
  updater: z.object({
    autoCheck: z.boolean(),
  }),
  autoStartEnabled: z.boolean(),
  timezone: z.string(),
  onboardingStep: z.number().int().min(0).max(7),
  deviceId: z.string().nullable(),
  /** REST transport: HTTPS base URL implementing POST /sync/push and GET /sync/pull */
  syncEndpoint: z.string().nullable(),
  syncToken: z.string().nullable(),
  syncEnabled: z.boolean(),
  syncProvider: z.enum(['none', 'supabase', 'rest']),
  syncSupabaseUrl: z.string().nullable(),
  syncSupabaseAnonKey: z.string().nullable(),
  defaultPomodoroPreset: pomodoroPresetSchema,
  customPomodoro: pomodoroConfigSchema.nullable(),
})

export type SettingsDTO = z.infer<typeof settingsSchema>

export const settingsPatchSchema = z.object({
  schemaVersion: settingsSchema.shape.schemaVersion.optional(),
  theme: settingsSchema.shape.theme.optional(),
  onboardingCompleted: settingsSchema.shape.onboardingCompleted.optional(),
  minimizeToTray: settingsSchema.shape.minimizeToTray.optional(),
  globalHotkeys: settingsSchema.shape.globalHotkeys.partial().optional(),
  updater: settingsSchema.shape.updater.partial().optional(),
  autoStartEnabled: settingsSchema.shape.autoStartEnabled.optional(),
  timezone: settingsSchema.shape.timezone.optional(),
  onboardingStep: settingsSchema.shape.onboardingStep.optional(),
  deviceId: settingsSchema.shape.deviceId.optional(),
  syncEndpoint: settingsSchema.shape.syncEndpoint.optional(),
  syncToken: settingsSchema.shape.syncToken.optional(),
  syncEnabled: settingsSchema.shape.syncEnabled.optional(),
  syncProvider: settingsSchema.shape.syncProvider.optional(),
  syncSupabaseUrl: settingsSchema.shape.syncSupabaseUrl.optional(),
  syncSupabaseAnonKey: settingsSchema.shape.syncSupabaseAnonKey.optional(),
  defaultPomodoroPreset: settingsSchema.shape.defaultPomodoroPreset.optional(),
  customPomodoro: settingsSchema.shape.customPomodoro.optional(),
})

export type SettingsPatchDTO = z.infer<typeof settingsPatchSchema>
