import type { TaskRow } from '../db/repositories/tasks'
import type { ReflectionRow } from '../db/repositories/reflections'
import type { SessionRow } from '../db/repositories/sessions'

export type SyncBatch = {
  deviceId: string
  since: number
  rows: {
    tasks: TaskRow[]
    sessions: SessionRow[]
    reflections: ReflectionRow[]
  }
}

export type PushConflictRecord = {
  tableName: 'tasks' | 'task_sessions' | 'reflections'
  rowId: string
  localRow: Record<string, unknown>
  remoteRow: Record<string, unknown>
}

export interface SyncAdapter {
  push(batch: SyncBatch): Promise<{ ok: boolean; conflicts: PushConflictRecord[] }>
  pull(args: { since: number; deviceId: string }): Promise<SyncBatch>
  health(): Promise<{ ok: boolean; message?: string }>
}
