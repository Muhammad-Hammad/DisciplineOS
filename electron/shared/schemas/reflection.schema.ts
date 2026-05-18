import { z } from 'zod'

import { reflectionCaptureStatusSchema } from './session.schema'
import { idSchema } from './ids'

export const reflectionSchema = z.object({
  id: idSchema,
  sessionId: idSchema,
  taskId: idSchema,
  body: z.string().nullable(),
  status: reflectionCaptureStatusSchema,
  createdAt: z.number().int(),
})

export type ReflectionDTO = z.infer<typeof reflectionSchema>
