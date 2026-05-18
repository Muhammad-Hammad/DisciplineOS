import { z } from 'zod'

import type { ReflectionCaptureStatus, SessionKind, SessionStatus } from '../domain/enums'
import { idSchema } from './ids'

export const sessionKindSchema: z.ZodType<SessionKind> = z.enum(['work', 'shortBreak', 'longBreak'])

export const sessionStatusSchema: z.ZodType<SessionStatus> = z.enum([
  'upcoming',
  'in_progress',
  'completed',
  'skipped',
  'cancelled',
])

export const reflectionCaptureStatusSchema: z.ZodType<ReflectionCaptureStatus> = z.enum([
  'pending',
  'submitted',
  'no-response',
  'skipped',
])

export const taskSessionSchema = z.object({
  id: idSchema,
  taskId: idSchema,
  kind: sessionKindSchema,
  startedAt: z.number().int(),
  endedAt: z.number().int().nullable(),
  status: sessionStatusSchema,
  notificationSentAt: z.number().int().nullable(),
})

export type TaskSessionDTO = z.infer<typeof taskSessionSchema>

export const openReflectionPayloadSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('fromNotification'),
    sessionId: idSchema,
    prefilledStatus: z.string().nullable(),
  }),
  z.object({
    mode: z.literal('manual'),
    taskId: idSchema.optional(),
    sessionId: idSchema.optional(),
  }),
])

export type OpenReflectionPayload = z.infer<typeof openReflectionPayloadSchema>

export const submitReflectionPayloadSchema = z.object({
  sessionId: idSchema,
  body: z.string().nullable(),
})

export type SubmitReflectionPayloadDTO = z.infer<typeof submitReflectionPayloadSchema>
