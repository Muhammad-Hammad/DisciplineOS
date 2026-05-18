import { z } from 'zod'

export const presenceSampleSchema = z.object({
  ts: z.number().int(),
  idleSeconds: z.number().int().nonnegative(),
})

export type PresenceSampleDTO = z.infer<typeof presenceSampleSchema>
