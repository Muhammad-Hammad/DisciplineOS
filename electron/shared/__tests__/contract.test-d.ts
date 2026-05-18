/**
 * Static contract: `Api` payloads and awaited returns must mirror the DTOs enforced by Zod on the main process.
 * Compile-time only; if `tsc` breaks here, reconcile `Api` vs `electron/shared/schemas/*` before shipping.
 */
import type {
  Api,
  CalendarRangePayload,
  CrashRecoveryPromptDTO,
} from '../api'
import type { ImportDryRunResultDTO } from '../schemas/import.schema'
import type {
  OpenReflectionPayload,
  SubmitReflectionPayloadDTO,
  TaskSessionDTO,
} from '../schemas/session.schema'
import type { ReflectionDTO } from '../schemas/reflection.schema'
import type { SettingsDTO, SettingsPatchDTO } from '../schemas/settings.schema'
import type {
  CreateTaskInputDTO,
  TaskDTO,
  UpdateTaskInputDTO,
} from '../schemas/task.schema'

/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- distributive `Equals<A,B>` probe needs distinct type parameters */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false
/* eslint-enable @typescript-eslint/no-unnecessary-type-parameters */

type Expect<_T extends true> = _T

type _taskList = Expect<Equals<Awaited<ReturnType<Api['task']['listToday']>>, TaskDTO[]>>
type _taskCreateP = Expect<Equals<Parameters<Api['task']['create']>[0], CreateTaskInputDTO>>
type _taskCreateR = Expect<Equals<Awaited<ReturnType<Api['task']['create']>>, TaskDTO>>
type _taskUpdateP = Expect<Equals<Parameters<Api['task']['update']>[0], UpdateTaskInputDTO>>
type _taskUpdateR = Expect<Equals<Awaited<ReturnType<Api['task']['update']>>, TaskDTO>>
type _taskRemove = Expect<Equals<Parameters<Api['task']['remove']>[0], string>>

type _calendarRangeP = Expect<Equals<Parameters<Api['calendar']['range']>[0], CalendarRangePayload>>

type _reflectionsResult = Expect<
  Equals<
    Awaited<ReturnType<Api['analytics']['reflections']>>,
    { items: ReflectionDTO[]; nextCursor: number | null }
  >
>

type _sessionOpenReflection = Expect<
  Equals<Parameters<Api['session']['openReflection']>[0], OpenReflectionPayload>
>

type _sessionSubmit = Expect<
  Equals<Parameters<Api['session']['submitReflection']>[0], SubmitReflectionPayloadDTO>
>

type _sessionActive = Expect<
  Equals<Awaited<ReturnType<Api['session']['getActiveSession']>>, TaskSessionDTO | null>
>

type _settingsGet = Expect<Equals<Awaited<ReturnType<Api['settings']['get']>>, SettingsDTO>>
type _settingsPatch = Expect<Equals<Parameters<Api['settings']['update']>[0], SettingsPatchDTO>>

type _timerState = Expect<
  Equals<
    Awaited<ReturnType<Api['timer']['getState']>>,
    Api['timer']['getState'] extends () => Promise<infer U> ? U : never
  >
>

type _importerPickJson = Expect<
  Equals<Awaited<ReturnType<Api['importer']['pickJsonThenPreview']>>, ImportDryRunResultDTO>
>
type _importerCommitJsonTextPayload = Expect<
  Equals<Parameters<Api['importer']['commitJsonFromText']>[0], { text: string }>
>

type _crashList = Expect<Equals<Awaited<ReturnType<Api['crashRecovery']['list']>>, CrashRecoveryPromptDTO>>

type _analyticsExportCsv = Expect<
  Equals<
    Awaited<ReturnType<Api['analytics']['exportCsv']>>,
    { ok: boolean; path: string | null; error?: string | null }
  >
>

type _analyticsExportCsvPayload = Expect<
  Equals<Parameters<Api['analytics']['exportCsv']>[0], { filePath: string }>
>
