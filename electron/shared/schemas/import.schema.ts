import { z } from 'zod'

import { createTaskInputSchema } from './task.schema'

export const jsonImportEnvelopeSchema = z.object({
  version: z.number().int().nonnegative(),
  tasks: z.array(createTaskInputSchema),
})

export type JsonImportEnvelope = z.infer<typeof jsonImportEnvelopeSchema>

export const importLineErrorSchema = z.object({
  line: z.number().int().nonnegative().optional(),
  path: z.string(),
  message: z.string(),
  fixHint: z.string(),
})

export type ImportLineErrorDTO = z.infer<typeof importLineErrorSchema>

export const importDryRunResultSchema = z.object({
  path: z.string(),
  ok: z.boolean(),
  parsed: z.array(createTaskInputSchema),
  errors: z.array(importLineErrorSchema),
})

export type ImportDryRunResultDTO = z.infer<typeof importDryRunResultSchema>

export const markdownImportOptsSchema = z.object({
  text: z.string(),
})
