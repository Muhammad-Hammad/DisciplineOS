import {
  createClient,
  type PostgrestMaybeSingleResponse,
  type PostgrestResponse,
  type SupabaseClient,
} from '@supabase/supabase-js'

import { log } from '../logger'

import type { PushConflictRecord, SyncAdapter, SyncBatch } from './SyncAdapter'

import type { ReflectionRow } from '../db/repositories/reflections'
import type { SessionRow } from '../db/repositories/sessions'
import type { TaskRow } from '../db/repositories/tasks'

import {
  coerceReflectionPayload,
  coerceSessionPayload,
  coerceTaskPayload,
  reflectionLedgerTs,
  taskLedgerTs,
} from './mergeRemote'

function rowToRecord(row: TaskRow | SessionRow | ReflectionRow): Record<string, unknown> {
  return JSON.parse(JSON.stringify(row)) as Record<string, unknown>
}

function asRowRecord(candidate: unknown): Record<string, unknown> | null {
  return typeof candidate === 'object' &&
    candidate !== null &&
    !Array.isArray(candidate)
    ? (candidate as Record<string, unknown>)
    : null
}

async function readRemoteTask(client: SupabaseClient, id: string): Promise<TaskRow | null> {
  const res: PostgrestMaybeSingleResponse<unknown> = await client
    .from('tasks')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (res.error !== null) throw new Error(res.error.message)
  const rowUnknown: unknown = res.data
  if (rowUnknown === null) return null
  const rec = asRowRecord(rowUnknown)
  return rec === null ? null : coerceTaskPayload(rec)
}

async function readRemoteSession(client: SupabaseClient, id: string): Promise<SessionRow | null> {
  const res: PostgrestMaybeSingleResponse<unknown> = await client
    .from('task_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (res.error !== null) throw new Error(res.error.message)
  const rowUnknown: unknown = res.data
  if (rowUnknown === null) return null
  const rec = asRowRecord(rowUnknown)
  return rec === null ? null : coerceSessionPayload(rec)
}

async function readRemoteReflection(
  client: SupabaseClient,
  id: string,
): Promise<ReflectionRow | null> {
  const res: PostgrestMaybeSingleResponse<unknown> = await client
    .from('reflections')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (res.error !== null) throw new Error(res.error.message)
  const rowUnknown: unknown = res.data
  if (rowUnknown === null) return null
  const rec = asRowRecord(rowUnknown)
  return rec === null ? null : coerceReflectionPayload(rec)
}

/**
 * Supabase mirror of local SQLite tables `tasks`, `task_sessions`, `reflections` (snake_case columns).
 * Requires RLS policies appropriate for the anon key (typically per-user locked down).
 */
export function createSupabaseSyncAdapter(url: string, anonKey: string): SyncAdapter {
  const client = createClient(url.trim(), anonKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  return {
    async health(): Promise<{ ok: boolean; message?: string }> {
      try {
        const ping = await client.from('tasks').select('id').limit(1)
        if (ping.error !== null) return { ok: false, message: ping.error.message }
        return { ok: true }
      } catch (e: unknown) {
        return { ok: false, message: e instanceof Error ? e.message : 'supabase health failed' }
      }
    },

    async push(batch: SyncBatch): Promise<{ ok: boolean; conflicts: PushConflictRecord[] }> {
      const conflicts: PushConflictRecord[] = []

      for (const row of batch.rows.tasks) {
        const remote = await readRemoteTask(client, row.id)
        const localTs = taskLedgerTs(row)
        if (remote !== null && taskLedgerTs(remote) > localTs) {
          conflicts.push({
            tableName: 'tasks',
            rowId: row.id,
            localRow: rowToRecord(row),
            remoteRow: rowToRecord(remote),
          })
          continue
        }
        const upsertRes = await client.from('tasks').upsert(rowToRecord(row), { onConflict: 'id' })
        if (upsertRes.error !== null) throw new Error(`tasks upsert ${row.id}: ${upsertRes.error.message}`)
      }

      for (const row of batch.rows.sessions) {
        const remote = await readRemoteSession(client, row.id)
        const localTs = row.updated_at ?? row.started_at
        const remoteTs = remote === null ? 0 : remote.updated_at ?? remote.started_at
        if (remote !== null && remoteTs > localTs) {
          conflicts.push({
            tableName: 'task_sessions',
            rowId: row.id,
            localRow: rowToRecord(row),
            remoteRow: rowToRecord(remote),
          })
          continue
        }
        const upsertRes = await client
          .from('task_sessions')
          .upsert(rowToRecord(row), { onConflict: 'id' })
        if (upsertRes.error !== null)
          throw new Error(`task_sessions upsert ${row.id}: ${upsertRes.error.message}`)
      }

      for (const row of batch.rows.reflections) {
        const remote = await readRemoteReflection(client, row.id)
        const localTs = reflectionLedgerTs(row)
        if (remote !== null && reflectionLedgerTs(remote) > localTs) {
          conflicts.push({
            tableName: 'reflections',
            rowId: row.id,
            localRow: rowToRecord(row),
            remoteRow: rowToRecord(remote),
          })
          continue
        }
        const upsertRes = await client
          .from('reflections')
          .upsert(rowToRecord(row), { onConflict: 'id' })
        if (upsertRes.error !== null)
          throw new Error(`reflections upsert ${row.id}: ${upsertRes.error.message}`)
      }

      return { ok: conflicts.length === 0, conflicts }
    },

    async pull(args: { since: number; deviceId: string }): Promise<SyncBatch> {
      const since = args.since
      const self = args.deviceId

      const tasksRes: PostgrestResponse<unknown> = await client
        .from('tasks')
        .select('*')
        .neq('device_id', self)
      if (tasksRes.error !== null) throw new Error(tasksRes.error.message)
      const tasksPayload: unknown[] = tasksRes.data
      const tasks = tasksPayload
        .map((rowUnknown) => asRowRecord(rowUnknown))
        .filter((rec): rec is Record<string, unknown> => rec !== null)
        .map((rec) => coerceTaskPayload(rec))
        .filter((r) => taskLedgerTs(r) > since)

      const sessionsRes: PostgrestResponse<unknown> = await client
        .from('task_sessions')
        .select('*')
        .neq('device_id', self)
      if (sessionsRes.error !== null) throw new Error(sessionsRes.error.message)
      const sessionsPayload: unknown[] = sessionsRes.data
      const sessions = sessionsPayload
        .map((rowUnknown) => asRowRecord(rowUnknown))
        .filter((rec): rec is Record<string, unknown> => rec !== null)
        .map((rec) => coerceSessionPayload(rec))
        .filter((r) => (r.updated_at ?? r.started_at) > since)

      const reflectionsRes: PostgrestResponse<unknown> = await client
        .from('reflections')
        .select('*')
        .neq('device_id', self)
      if (reflectionsRes.error !== null) throw new Error(reflectionsRes.error.message)
      const reflectionsPayload: unknown[] = reflectionsRes.data
      const reflections = reflectionsPayload
        .map((rowUnknown) => asRowRecord(rowUnknown))
        .filter((rec): rec is Record<string, unknown> => rec !== null)
        .map((rec) => coerceReflectionPayload(rec))
        .filter((r) => reflectionLedgerTs(r) > since)

      log.debug(
        `[sync/supabase] pull since=${String(since)} tasks=${String(tasks.length)} sessions=${String(sessions.length)} refs=${String(reflections.length)}`,
      )

      return {
        deviceId: self,
        since,
        rows: { tasks, sessions, reflections },
      }
    },
  }
}