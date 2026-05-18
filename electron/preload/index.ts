import { contextBridge, ipcRenderer } from 'electron'

import type {
  Api,
  BannerPayload,
  CalendarRangePayload,
  CrashRecoveryPromptDTO,
  NavigatePayload,
  PomodoroTimerStateDTO,
  StatusChangedPayload,
  TickPayload,
  TodaySummaryDTO,
  Unsubscribe,
  CalendarEventDTO,
  CategoryBreakdownDTO,
  HeatmapBucketDTO,
} from '../shared/api'
import type { ImportDryRunResultDTO } from '../shared/schemas/import.schema'
import type {
  OpenReflectionPayload,
  SubmitReflectionPayloadDTO,
  TaskSessionDTO,
} from '../shared/schemas/session.schema'
import type { ReflectionDTO } from '../shared/schemas/reflection.schema'
import type { RecapListRowDTO, RecapSummaryDTO } from '../shared/schemas/recap.schema'
import type {
  SyncConflictListItemDTO,
  SyncConfigureDTO,
  SyncResolvePayloadDTO,
  SyncResultDTO,
  SyncStatusDTO,
} from '../shared/schemas/sync.schema'
import type { SettingsDTO, SettingsPatchDTO } from '../shared/schemas/settings.schema'
import type { CreateTaskInputDTO, TaskDTO, UpdateTaskInputDTO } from '../shared/schemas/task.schema'

import { IPC_CHANNELS } from '../shared/ipcChannels'

const INV = IPC_CHANNELS.invoke
const RCV = IPC_CHANNELS.renderer

async function ipc<Result>(channel: string, payload?: unknown): Promise<Result> {
  const raw: unknown = await ipcRenderer.invoke(channel, payload)
  return raw as Result
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- event payload types differ per channel
function subscribe<EventPayload>(
  channel: string,
  listener: (payload: EventPayload) => void,
): Unsubscribe {
  const wrapped = (_evt: unknown, payload: unknown): void => {
    listener(payload as EventPayload)
  }
  ipcRenderer.on(channel, wrapped)
  return (): void => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

const preloadBridge = {
  task: {
    listToday: (): Promise<TaskDTO[]> => ipc(INV.task.listToday),
    create: (input: CreateTaskInputDTO): Promise<TaskDTO> => ipc(INV.task.create, input),
    update: (input: UpdateTaskInputDTO): Promise<TaskDTO> => ipc(INV.task.update, input),
    editSeries: (payload: {
      parentId: string
      patch: Partial<CreateTaskInputDTO>
    }): Promise<TaskDTO> => ipc(INV.task.editSeries, payload),
    remove: (id: string): Promise<void> => ipc(INV.task.remove, id),
  },

  calendar: {
    range: (input: CalendarRangePayload): Promise<CalendarEventDTO[]> =>
      ipc(INV.calendar.range, input),
    reschedule: (payload: {
      taskId: string
      startsAtMs: number
    }): Promise<TaskDTO> => ipc(INV.calendar.reschedule, payload),
  },

  analytics: {
    summary: (): Promise<TodaySummaryDTO> => ipc(INV.analytics.summary),
    heatmap: (monthsBack: number): Promise<HeatmapBucketDTO[]> =>
      ipc(INV.analytics.heatmap, monthsBack),
    reflections: (opts: {
      cursor: number | null
      limit: number
      query: string
    }): Promise<{ items: ReflectionDTO[]; nextCursor: number | null }> =>
      ipc(INV.analytics.reflections, opts),
    exportCsv: (payload: {
      filePath: string
    }): Promise<{ ok: boolean; path: string | null; error?: string | null }> =>
      ipc(INV.analytics.exportCsv, payload),
    categoryBreakdown: (monthsBack: number): Promise<CategoryBreakdownDTO[]> =>
      ipc(INV.analytics.categoryBreakdown, monthsBack),
  },
  session: {
    getActiveSession: (): Promise<TaskSessionDTO | null> =>
      ipc(INV.session.getActiveSession),
    pauseTimer: (): Promise<void> => ipc(INV.session.pauseTimer),
    resumeTimer: (): Promise<void> => ipc(INV.session.resumeTimer),
    skipPhase: (): Promise<void> => ipc(INV.session.skipPhase),
    stopSession: (): Promise<void> => ipc(INV.session.stopSession),
    openReflection: (payload: OpenReflectionPayload): Promise<void> =>
      ipc(INV.session.openReflection, payload),
    submitReflection: (payload: SubmitReflectionPayloadDTO): Promise<void> =>
      ipc(INV.session.submitReflection, payload),
  },

  onboarding: {
    getState: (): Promise<{ step: number; completed: boolean }> =>
      ipc(INV.onboarding.getState),
    advance: (payload: { nextStep: number }): Promise<void> =>
      ipc(INV.onboarding.advance, payload),
    finish: (): Promise<void> => ipc(INV.onboarding.finish),
  },

  importer: {
    pickJsonThenPreview: (): Promise<ImportDryRunResultDTO> =>
      ipc(INV.importer.pickJsonThenPreview),
    previewJsonText: (payload: { text: string }): Promise<ImportDryRunResultDTO> =>
      ipc(INV.importer.previewJsonText, payload),
    previewMarkdown: (payload: { text: string }): Promise<ImportDryRunResultDTO> =>
      ipc(INV.importer.previewMarkdown, payload),
    commitJson: (payload: { filePath: string }): Promise<{ ok: boolean; imported: number }> =>
      ipc(INV.importer.commitJson, payload),
    commitJsonFromText: (payload: {
      text: string
    }): Promise<{ ok: boolean; imported: number }> => ipc(INV.importer.commitJsonFromText, payload),
    commitMarkdown: (payload: { text: string }): Promise<{ ok: boolean; imported: number }> =>
      ipc(INV.importer.commitMarkdown, payload),
  },

  crashRecovery: {
    list: (): Promise<CrashRecoveryPromptDTO> => ipc(INV.crashRecovery.list),
    resolve: (payload: {
      mode: 'resume' | 'discard'
      sessionIds: string[]
    }): Promise<void> => ipc(INV.crashRecovery.resolve, payload),
  },

  updater: {
    checkForUpdatesManual: (): Promise<void> => ipc(INV.updater.checkForUpdatesManual),
  },

  hotkeys: {
    register: (accel: string): Promise<{ ok: boolean; error: string | null }> =>
      ipc(INV.hotkeys.register, accel),
    unregisterAll: (): Promise<void> => ipc(INV.hotkeys.unregisterAll),
  },
  demo: {
    loadDemoData: (): Promise<{ ok: boolean }> => ipc(INV.demo.loadDemoData),
  },
  recap: {
    get: (weekKey: string): Promise<RecapSummaryDTO | null> => ipc(INV.recap.get, weekKey),
    list: (): Promise<RecapListRowDTO[]> => ipc(INV.recap.list),
  },

  sync: {
    status: (): Promise<SyncStatusDTO> => ipc(INV.sync.status),
    runNow: (): Promise<SyncResultDTO> => ipc(INV.sync.runNow),
    configure: (input: SyncConfigureDTO): Promise<SettingsDTO> => ipc(INV.sync.configure, input),
    listConflicts: (): Promise<SyncConflictListItemDTO[]> => ipc(INV.sync.listConflicts),
    resolveConflict: (payload: SyncResolvePayloadDTO): Promise<void> =>
      ipc(INV.sync.resolveConflict, payload),
  },

  settings: {
    get: (): Promise<SettingsDTO> => ipc(INV.settings.get),
    update: (patch: SettingsPatchDTO): Promise<SettingsDTO> =>
      ipc(INV.settings.update, patch),
  },

  timer: {
    getState: (): Promise<PomodoroTimerStateDTO> => ipc(INV.timer.getState),
  },

  notifications: {
    permissionProbe: (): Promise<{ supported: boolean; granted: unknown }> =>
      ipc(INV.notifications.permissionProbe),
  },
  navigate: {
    recapWeek: (weekKey: string): Promise<void> =>
      ipc(INV.navigate.recapWeek, weekKey),
  },

  system: {
    openLogFolder: (): Promise<{ ok: boolean }> => ipc(INV.system.openLogFolder),
    backupNow: (): Promise<{ path: string }> => ipc(INV.system.backupNow),
    showOpenDialog: (
      opts?: Readonly<{
        filters?: ReadonlyArray<{ name: string; extensions: readonly string[] }>
      }>,
    ): Promise<string | null> => ipc(INV.system.showOpenDialog, opts ?? {}),
    showSaveDialog: (
      opts?: Readonly<{
        defaultPath?: string
        filters?: ReadonlyArray<{ name: string; extensions: readonly string[] }>
      }>,
    ): Promise<string | null> => ipc(INV.system.showSaveDialog, opts ?? {}),
    sendTestNotification: (): Promise<{ ok: boolean; error?: string }> =>
      ipc(INV.system.sendTestNotification),
    setAutoStart: (payload: { enabled: boolean }): Promise<{ ok: boolean }> =>
      ipc(INV.system.setAutoStart, payload),
  },
  on: {
    timerTick: (callback: (evt: TickPayload) => void): Unsubscribe =>
      subscribe<TickPayload>(RCV.timerTick, callback),
    statusChanged: (callback: (evt: StatusChangedPayload) => void): Unsubscribe =>
      subscribe<StatusChangedPayload>(RCV.statusChanged, callback),

    banner: (callback: (evt: BannerPayload) => void): Unsubscribe =>
      subscribe<BannerPayload>(RCV.banner, callback),
    updater: (
      callback: (evt: { downloaded: boolean; error?: string | null }) => void,
    ): Unsubscribe =>
      subscribe<{ downloaded: boolean; error?: string | null }>(RCV.updater, callback),
    reflectionRequired: (
      callback: (evt: {
        sessionId: string
        taskId: string
        expiresAtMs: number
      }) => void,
    ): Unsubscribe =>
      subscribe<{ sessionId: string; taskId: string; expiresAtMs: number }>(
        RCV.reflectionRequired,
        callback,
      ),
    navigate: (callback: (evt: NavigatePayload) => void): Unsubscribe =>
      subscribe<NavigatePayload>(RCV.navigate, callback),

    crashRecoveryPrompt: (
      callback: (evt: { sessions: CrashRecoveryPromptDTO['sessions'] }) => void,
    ): Unsubscribe =>
      subscribe<{ sessions: CrashRecoveryPromptDTO['sessions'] }>(
        RCV.crashRecoveryPrompt,
        callback,
      ),
  },
} satisfies Api

contextBridge.exposeInMainWorld('api', Object.freeze(preloadBridge))
