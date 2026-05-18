import { z } from 'zod'

import type { TaskStatus } from '../domain/enums'
import { idSchema } from './ids'

export const taskStatusSchema: z.ZodType<TaskStatus> = z.enum([
  'upcoming',
  'in_progress',
  'completed',
  'missed-absent',
  'missed-ignored',
  'no-response',
])

export const taskSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  startsAt: z.number().int(),
  durationMin: z.number().int().positive(),
  status: taskStatusSchema,
  category: z.string().nullable(),
  priority: z.number().int().min(1).max(5),
  workMin: z.number().int().positive(),
  shortBreakMin: z.number().int().nonnegative(),
  longBreakMin: z.number().int().nonnegative(),
  pomodorosUntilLong: z.number().int().positive(),
  currentPomodoroIndex: z.number().int().nonnegative(),
  pausedSeconds: z.number().int().nonnegative(),
  repeatRule: z.string().nullable(),
  parentRecurringId: idSchema.nullable(),
  dirty: z.boolean(),
  updatedAt: z.number().int().nullable(),
  reflectionRequired: z.boolean(),
})

export const createTaskInputSchema = z.object({
  title: z.string().min(1),
  startsAt: z.number().int(),
  durationMin: z.number().int().positive(),
  category: z.string().optional(),
  priority: z.number().int().min(1).max(5).optional(),
  workMin: z.number().int().positive().optional(),
  shortBreakMin: z.number().int().nonnegative().optional(),
  longBreakMin: z.number().int().nonnegative().optional(),
  pomodorosUntilLong: z.number().int().positive().optional(),
  repeatRule: z.string().nullable().optional(),
})

export const updateTaskInputSchema = createTaskInputSchema
  .partial()
  .extend({
    id: idSchema,
  })

export type TaskDTO = z.infer<typeof taskSchema>

export type CreateTaskInputDTO = z.infer<typeof createTaskInputSchema>

export type UpdateTaskInputDTO = z.infer<typeof updateTaskInputSchema>
