import type { ZodError } from 'zod'

import type { SQLiteDatabase } from '../db/sqlite'

import type { ImportDryRunResultDTO } from '../../shared/schemas/import.schema'
import type { JsonImportEnvelope } from '../../shared/schemas/import.schema'
import type { CreateTaskInputDTO } from '../../shared/schemas/task.schema'
import { jsonImportEnvelopeSchema } from '../../shared/schemas/import.schema'

import { upsertTask } from '../db/repositories/tasks'

function formatJsonPath(parts: readonly (string | number)[]): string {
  if (parts.length === 0) return '$'
  let out = '$'
  for (const p of parts) {
    out += typeof p === 'number' ? `[${String(p)}]` : `.${p}`
  }
  return out
}

function zodIssuesToErrors(err: ZodError): ImportDryRunResultDTO['errors'] {
  return err.issues.map((iss) => ({
    path: formatJsonPath(iss.path),
    message: iss.message,
    fixHint:
      'Each task needs title (non-empty), startsAt epoch ms, durationMin>0; optionally category, priority 1–5, workMin, shortBreakMin, longBreakMin, pomodorosUntilLong, repeatRule.',
  }))
}

/** Validate JSON importer envelope and normalize tasks ready for SQLite upserts. */
export function dryRunJsonEnvelope(text: string, pathLabel: string): ImportDryRunResultDTO {
  let raw: unknown
  try {
    raw = JSON.parse(text) as unknown
  } catch (parseErr: unknown) {
    return {
      path: pathLabel,
      ok: false,
      parsed: [],
      errors: [
        {
          path: '$',
          message: parseErr instanceof Error ? parseErr.message : 'Invalid JSON syntax.',
          fixHint: 'Remove trailing commas and ensure braces/brackets balance.',
        },
      ],
    }
  }

  const validated = jsonImportEnvelopeSchema.safeParse(raw)
  if (!validated.success) {
    return {
      path: pathLabel,
      ok: false,
      parsed: [],
      errors: zodIssuesToErrors(validated.error),
    }
  }

  return {
    path: pathLabel,
    ok: true,
    parsed: validated.data.tasks.map((t) => ({ ...t })),
    errors: [],
  }
}

function ingestParsedTasks(db: SQLiteDatabase, tasks: readonly CreateTaskInputDTO[]): number {
  let n = 0
  for (const task of tasks) {
    upsertTask(db, task)
    n += 1
  }
  return n
}

export function ingestJsonEnvelope(db: SQLiteDatabase, envelope: JsonImportEnvelope): number {
  return ingestParsedTasks(db, envelope.tasks)
}

export function ingestJsonFromText(
  db: SQLiteDatabase,
  text: string,
): { ok: true; imported: number } | { ok: false; detail: string } {
  const dry = dryRunJsonEnvelope(text, '[inline]')
  if (!dry.ok) {
    for (const row of dry.errors) {
      return { ok: false, detail: row.message }
    }
    return { ok: false, detail: 'validation failed' }
  }
  return { ok: true, imported: ingestParsedTasks(db, dry.parsed) }
}
