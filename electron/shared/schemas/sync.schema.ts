import { z } from 'zod'

export const syncTableSchema = z.enum(['tasks', 'task_sessions', 'reflections'])

export type SyncTableNameDTO = z.infer<typeof syncTableSchema>

export const syncConflictListItemSchema = z.object({
  id: z.string().uuid(),
  tableName: syncTableSchema,
  rowId: z.string(),
  detectedAtMs: z.number().int(),
  localRow: z.record(z.string(), z.unknown()),
  remoteRow: z.record(z.string(), z.unknown()),
})

export type SyncConflictListItemDTO = z.infer<typeof syncConflictListItemSchema>

export const syncResultSchema = z.object({
  pushed: z.number().int(),
  pulled: z.number().int(),
  conflicts: z.number().int(),
})

export type SyncResultDTO = z.infer<typeof syncResultSchema>

export const syncStatusSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(['none', 'supabase', 'rest']),
  lastSyncedAtMs: z.number().int().nullable(),
  pendingConflicts: z.number().int(),
})

export type SyncStatusDTO = z.infer<typeof syncStatusSchema>

export const syncConfigureSchema = z
  .object({
    syncEnabled: z.boolean(),
    provider: z.enum(['none', 'supabase', 'rest']),
    restEndpoint: z.string().url().nullable().optional(),
    restToken: z.string().nullable().optional(),
    supabaseUrl: z.string().url().nullable().optional(),
    supabaseAnonKey: z.string().nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.provider === 'supabase' && v.syncEnabled) {
      if (v.supabaseUrl === undefined || v.supabaseUrl === null || v.supabaseUrl.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'supabaseUrl required when enabling Supabase sync',
          path: ['supabaseUrl'],
        })
      }
      if (
        v.supabaseAnonKey === undefined ||
        v.supabaseAnonKey === null ||
        v.supabaseAnonKey.trim().length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'supabaseAnonKey required when enabling Supabase sync',
          path: ['supabaseAnonKey'],
        })
      }
    }
    if (v.provider === 'rest' && v.syncEnabled) {
      if (
        v.restEndpoint === undefined ||
        v.restEndpoint === null ||
        v.restEndpoint.length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'restEndpoint required when enabling REST sync',
          path: ['restEndpoint'],
        })
      }
      if (!(v.restEndpoint ?? '').startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'REST sync requires HTTPS URLs only',
          path: ['restEndpoint'],
        })
      }
    }
  })

export type SyncConfigureDTO = z.infer<typeof syncConfigureSchema>

export const syncResolvePayloadSchema = z.object({
  id: z.string().uuid(),
  resolution: z.union([
    z.literal('mine'),
    z.literal('theirs'),
    z.object({
      merged: z.record(z.string(), z.unknown()),
    }),
  ]),
})

export type SyncResolvePayloadDTO = z.infer<typeof syncResolvePayloadSchema>

export const syncBatchWireSchema = z.object({
  deviceId: z.string(),
  since: z.number(),
  rows: z.object({
    tasks: z.array(z.record(z.string(), z.unknown())),
    sessions: z.array(z.record(z.string(), z.unknown())),
    reflections: z.array(z.record(z.string(), z.unknown())),
  }),
})

export type SyncBatchWireDTO = z.infer<typeof syncBatchWireSchema>
