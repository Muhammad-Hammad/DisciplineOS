export type TaskStatus = 'upcoming' | 'in_progress' | 'completed' | 'missed-absent' | 'missed-ignored' | 'no-response'

export type SessionKind = 'work' | 'shortBreak' | 'longBreak'

export type SessionStatus = 'upcoming' | 'in_progress' | 'completed' | 'skipped' | 'cancelled'

export type ReflectionCaptureStatus =
  | 'pending'
  | 'submitted'
  | 'no-response'
  | 'skipped'

export type MissedReasonKey = 'absent' | 'ignored' | 'no-response'

export type TrayIconState = 'running' | 'idle'
