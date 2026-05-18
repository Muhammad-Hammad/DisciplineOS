import type { CreateTaskInputDTO } from '@shared/schemas/task.schema'
import type { PomodoroPresetIdDTO } from '@shared/schemas/settings.schema'

export const PRESET_IDS = ['classic', 'deep_work', 'sprint', 'custom'] as const satisfies readonly PomodoroPresetIdDTO[]

/** Maps preset id to create-task-compatible pomodoro fields (duration aligns with cycles). */
export function pomodoroFieldsForPreset(id: Exclude<PomodoroPresetIdDTO, 'custom'>): Pick<
  CreateTaskInputDTO,
  'durationMin' | 'workMin' | 'shortBreakMin' | 'longBreakMin' | 'pomodorosUntilLong'
> {
  switch (id) {
    case 'classic':
      return {
        durationMin: 125,
        workMin: 25,
        shortBreakMin: 5,
        longBreakMin: 15,
        pomodorosUntilLong: 4,
      }
    case 'deep_work':
      return {
        durationMin: 200,
        workMin: 50,
        shortBreakMin: 10,
        longBreakMin: 25,
        pomodorosUntilLong: 3,
      }
    case 'sprint':
      return {
        durationMin: 108,
        workMin: 15,
        shortBreakMin: 3,
        longBreakMin: 15,
        pomodorosUntilLong: 6,
      }

    default: {
      const _never: never = id
      return _never
    }
  }
}
