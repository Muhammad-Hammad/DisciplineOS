import type { TrayIconState } from './domain/enums'
import type { ImportDryRunResultDTO } from './schemas/import.schema'
import type {
  SubmitReflectionPayloadDTO,
  TaskSessionDTO,
  OpenReflectionPayload,
} from './schemas/session.schema'
import type {
  ReflectionDTO,
} from './schemas/reflection.schema'
import type { SettingsDTO, SettingsPatchDTO } from './schemas/settings.schema'
import type {
  CreateTaskInputDTO,
  TaskDTO,
  UpdateTaskInputDTO,
} from './schemas/task.schema'
import type { RecapListRowDTO, RecapSummaryDTO } from './schemas/recap.schema'
import type {
  SyncConflictListItemDTO,
  SyncConfigureDTO,
  SyncResolvePayloadDTO,
  SyncResultDTO,
  SyncStatusDTO,
} from './schemas/sync.schema'

export type TickPayload = {
  serverNow: number
  remainingMsApprox: number | null
}

export type StatusChangedPayload = {
  sessionId: string
  taskId: string
  status: TaskDTO['status']
}

export type BannerPayload = {
  kind: 'reflection-expired'
  sessionId: string
  taskId: string
}

export type NavigatePayload = {
  path:
    | '/dashboard'
    | '/'
    | '/calendar'
    | '/analytics'
    | '/add'
    | '/onboarding'
    | '/settings'
    | `/settings/${string}`
    | `/recap/${string}`
}

export type PomodoroTimerStateDTO =
  | {
      variant: 'idle'
      meta: {
        tray: TrayIconState
        tooltip: string
      }
      nextStartsAtMs: number | null
      taskId?: undefined
      phaseEndsAtWallMs?: undefined
      phaseRemainingMsApprox?: undefined
    }
  | {
      variant: 'running'
      meta: {
        tray: TrayIconState
        tooltip: string
      }
      taskId: string
      phaseEndsAtWallMs: number
      phaseRemainingMsApprox: number | null
    }
  | {
      variant: 'paused'
      meta: {
        tray: TrayIconState
        tooltip: string
      }
      taskId: string
      phaseEndsAtWallMs: number | null
      pausedSecondsAccum: number | null
    }

export type TodaySummaryDTO = {
  completedPomodoros: number
  completedTasks: number
  minutesWorked: number
}

export type CalendarEventDTO = {
  id: string
  title: string
  startsAt: number
  endsAt: number
  status: TaskDTO['status']
  parentRecurringId: string | null
  repeatRule: string | null
}

export type CalendarRangePayload = {
  fromMs: number
  toMs: number
}

export type HeatmapBucketDTO = {
  dayMs: number
  minutesWorked: number
}

export type CategoryBreakdownDTO = {
  label: string
  minutes: number
}

export type HotkeyConflictDTO = {
  ok: boolean
  error: string | null
}

export type CrashRecoveryPromptDTO = {
  sessions: Array<Pick<TaskSessionDTO, 'id' | 'taskId' | 'startedAt' | 'kind'>>
}



export type Unsubscribe = () => void

export type Api = {
  task: {
    listToday: () => Promise<TaskDTO[]>
    create: (input: CreateTaskInputDTO) => Promise<TaskDTO>
    update: (input: UpdateTaskInputDTO) => Promise<TaskDTO>
    editSeries: (payload: { parentId: string; patch: Partial<CreateTaskInputDTO> }) => Promise<TaskDTO>
    remove: (id: string) => Promise<void>
  }
  calendar: {
    range: (input: CalendarRangePayload) => Promise<CalendarEventDTO[]>
    reschedule: (payload: { taskId: string; startsAtMs: number }) => Promise<TaskDTO>
  }
  analytics: {
    summary: () => Promise<TodaySummaryDTO>
    heatmap: (monthsBack: number) => Promise<HeatmapBucketDTO[]>
    reflections: (opts: {
      cursor: number | null
      limit: number
      query: string
    }) => Promise<{ items: ReflectionDTO[]; nextCursor: number | null }>
    exportCsv: (payload: { filePath: string }) => Promise<{ ok: boolean; path: string | null; error?: string | null }>
    categoryBreakdown: (monthsBack: number) => Promise<CategoryBreakdownDTO[]>
  }
  session: {
    getActiveSession: () => Promise<TaskSessionDTO | null>
    pauseTimer: () => Promise<void>
    resumeTimer: () => Promise<void>
    skipPhase: () => Promise<void>
    stopSession: () => Promise<void>
    openReflection: (payload: OpenReflectionPayload) => Promise<void>
    submitReflection: (payload: SubmitReflectionPayloadDTO) => Promise<void>
  }
  onboarding: {
    getState: () => Promise<{ step: number; completed: boolean }>
    advance: (payload: { nextStep: number }) => Promise<void>
    finish: () => Promise<void>
  }
  importer: {
    pickJsonThenPreview: () => Promise<ImportDryRunResultDTO>
    previewJsonText: (payload: { text: string }) => Promise<ImportDryRunResultDTO>
    previewMarkdown: (payload: { text: string }) => Promise<ImportDryRunResultDTO>
    commitJson: (payload: { filePath: string }) => Promise<{ ok: boolean; imported: number }>
    commitJsonFromText: (payload: { text: string }) => Promise<{ ok: boolean; imported: number }>
    commitMarkdown: (payload: { text: string }) => Promise<{ ok: boolean; imported: number }>
  }
  crashRecovery: {
    list: () => Promise<CrashRecoveryPromptDTO>
    resolve: (
      payload: { mode: 'resume' | 'discard'; sessionIds: string[] },
    ) => Promise<void>
  }
  updater: {
    checkForUpdatesManual: () => Promise<void>
  }
  hotkeys: {
    register: (accel: string) => Promise<HotkeyConflictDTO>
    unregisterAll: () => Promise<void>
  }
  demo: {
    loadDemoData: () => Promise<{ ok: boolean }>
  }
  recap: {
    get: (weekKey: string) => Promise<RecapSummaryDTO | null>
    list: () => Promise<RecapListRowDTO[]>
  }
  sync: {
    status: () => Promise<SyncStatusDTO>
    runNow: () => Promise<SyncResultDTO>
    configure: (input: SyncConfigureDTO) => Promise<SettingsDTO>
    listConflicts: () => Promise<SyncConflictListItemDTO[]>
    resolveConflict: (payload: SyncResolvePayloadDTO) => Promise<void>
  }
  settings: {
    get: () => Promise<SettingsDTO>
    update: (patch: SettingsPatchDTO) => Promise<SettingsDTO>
  }
  timer: {
    getState: () => Promise<PomodoroTimerStateDTO>
  }
  notifications: {
    permissionProbe: () => Promise<{ supported: boolean; granted: unknown }>
  }
  navigate: {
    recapWeek: (weekKey: string) => Promise<void>
  }
  system: {
    openLogFolder: () => Promise<{ ok: boolean }>
    backupNow: () => Promise<{ path: string }>
    showOpenDialog: (payload: {
      filters?: ReadonlyArray<{ name: string; extensions: readonly string[] }>
    }) => Promise<string | null>
    showSaveDialog: (payload: {
      defaultPath?: string
      filters?: ReadonlyArray<{ name: string; extensions: readonly string[] }>
    }) => Promise<string | null>
    sendTestNotification: () => Promise<{ ok: boolean; error?: string }>
    setAutoStart: (payload: { enabled: boolean }) => Promise<{ ok: boolean }>
  }
  on: {
    timerTick: (cb: (evt: TickPayload) => void) => Unsubscribe
    statusChanged: (cb: (evt: StatusChangedPayload) => void) => Unsubscribe
    banner: (cb: (evt: BannerPayload) => void) => Unsubscribe
    updater: (cb: (evt: { downloaded: boolean; error?: string | null }) => void) =>
      Unsubscribe
    reflectionRequired: (
      cb: (evt: { sessionId: string; taskId: string; expiresAtMs: number }) => void,
    ) => Unsubscribe
    navigate: (cb: (evt: NavigatePayload) => void) => Unsubscribe
    crashRecoveryPrompt: (
      cb: (evt: { sessions: CrashRecoveryPromptDTO['sessions'] }) => void,
    ) => Unsubscribe
  }
}
