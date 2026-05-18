import { z } from 'zod'

import { log } from '../logger'

import type { PushConflictRecord, SyncAdapter, SyncBatch } from './SyncAdapter'

import {
  coerceReflectionPayload,
  coerceSessionPayload,
  coerceTaskPayload,
} from './mergeRemote'

const syncConflictWireSchema = z.object({
  tableName: z.enum(['tasks', 'task_sessions', 'reflections']),
  rowId: z.string(),
  localRow: z.record(z.string(), z.unknown()),
  remoteRow: z.record(z.string(), z.unknown()),
})

function normalizeBase(endpoint: string): string {
  return endpoint.replace(/\/+$/, '')
}

function authHeaders(token: string | null): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== null && token.trim().length > 0) {
    h['Authorization'] = `Bearer ${token.trim()}`
  }
  return h
}

const rowsWireSchema = z.object({
  tasks: z.array(z.record(z.string(), z.unknown())),
  sessions: z.array(z.record(z.string(), z.unknown())),
  reflections: z.array(z.record(z.string(), z.unknown())),
})

const pullResponseSchema = z.object({
  deviceId: z.string(),
  since: z.number(),
  rows: rowsWireSchema,
})

const pushResponseSchema = z.object({
  ok: z.boolean(),
  conflicts: z.array(syncConflictWireSchema),
})

function toBatch(payload: z.infer<typeof pullResponseSchema>): SyncBatch {
  return {
    deviceId: payload.deviceId,
    since: payload.since,
    rows: {
      tasks: payload.rows.tasks.map((r) => coerceTaskPayload(r)),
      sessions: payload.rows.sessions.map((r) => coerceSessionPayload(r)),
      reflections: payload.rows.reflections.map((r) => coerceReflectionPayload(r)),
    },
  }
}

/** HTTPS-only generic REST transport: `POST {base}/sync/push`, `GET {base}/sync/pull`. */
export function createRestSyncAdapter(endpoint: string, token: string | null): SyncAdapter {
  const base = normalizeBase(endpoint)
  if (!base.startsWith('https://')) {
    throw new Error('REST sync requires an https:// endpoint')
  }

  const pushUrl = `${base}/sync/push`
  const pullUrl = (since: number, deviceId: string): string => {
    const q = new URLSearchParams({ since: String(since), deviceId })
    return `${base}/sync/pull?${q.toString()}`
  }

  return {
    async health(): Promise<{ ok: boolean; message?: string }> {
      try {
        const res = await fetch(base, { method: 'HEAD', signal: AbortSignal.timeout(12_000) })
        return { ok: res.ok, message: res.ok ? undefined : `HTTP ${String(res.status)}` }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'health probe failed'
        return { ok: false, message: msg }
      }
    },

    async push(batch: SyncBatch): Promise<{ ok: boolean; conflicts: PushConflictRecord[] }> {
      const res = await fetch(pushUrl, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(120_000),
      })
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(`sync push failed: HTTP ${String(res.status)} ${text}`)
      }
      const raw: unknown = await res.json()
      const parsed = pushResponseSchema.parse(raw)
      return { ok: parsed.ok, conflicts: parsed.conflicts }
    },

    async pull(args: { since: number; deviceId: string }): Promise<SyncBatch> {
      const res = await fetch(pullUrl(args.since, args.deviceId), {
        method: 'GET',
        headers: authHeaders(token),
        signal: AbortSignal.timeout(120_000),
      })
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(`sync pull failed: HTTP ${String(res.status)} ${text}`)
      }
      const raw: unknown = await res.json()
      const parsed = pullResponseSchema.parse(raw)
      log.debug(
        `[sync/rest] pulled tasks=${String(parsed.rows.tasks.length)} sessions=${String(parsed.rows.sessions.length)}`,
      )
      return toBatch(parsed)
    },
  }
}
