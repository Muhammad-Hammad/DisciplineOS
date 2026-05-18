import { z } from 'zod'

export const ipcEnvelopeSchema = <T extends z.ZodTypeAny>(schema: T) =>
  z.object({
    correlationId: z.string().uuid().optional(),
    payload: schema,
  })

export const filePathPayloadSchema = z.object({
  filePath: z.string().min(1),
})
