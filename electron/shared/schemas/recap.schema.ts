import { z } from 'zod'

export const recapSparklinePointSchema = z.object({
  dayKey: z.string(),
  completionRatePct: z.number(),
  sessionsTotal: z.number(),
})

export type RecapSparklinePointDTO = z.infer<typeof recapSparklinePointSchema>

export const recapReflectionSummarySchema = z.object({
  id: z.string(),
  body: z.string().nullable(),
  createdAt: z.number().int(),
  taskTitle: z.string(),
})

export type RecapReflectionSummaryDTO = z.infer<typeof recapReflectionSummarySchema>

export const recapSummarySchema = z.object({
  weekKey: z.string(),
  weekStartMs: z.number().int(),
  weekEndMs: z.number().int(),
  completionRatePct: z.number(),
  sessionsCompleted: z.number().int(),
  sessionsTotal: z.number().int(),
  topCategory: z.string().nullable(),
  worstDayLabel: z.string().nullable(),
  reflectionWordCount: z.number().int(),
  dailyRates: z.array(recapSparklinePointSchema),
  reflections: z.array(recapReflectionSummarySchema),
})

export type RecapSummaryDTO = z.infer<typeof recapSummarySchema>

export const recapListRowSchema = z.object({
  weekKey: z.string(),
  createdAt: z.number().int(),
})

export type RecapListRowDTO = z.infer<typeof recapListRowSchema>
