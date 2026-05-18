import type { PomodoroConfigDTO, PomodoroPresetIdDTO } from '../schemas/settings.schema'

export const POMODORO_PRESET_META: Readonly<
  Record<Exclude<PomodoroPresetIdDTO, 'custom'>, { title: string; subtitle: string }>
> = {
  classic: { title: 'Classic', subtitle: '25 / 5 (x4)' },
  deep_work: { title: 'Deep Work', subtitle: '50 / 10 (x3)' },
  sprint: { title: 'Sprint', subtitle: '15 / 3 (x6)' },
}

export function configForPresetId(
  id: PomodoroPresetIdDTO,
  custom: PomodoroConfigDTO | null,
): PomodoroConfigDTO {
  switch (id) {
    case 'classic':
      return { workMin: 25, shortBreakMin: 5, longBreakMin: 15, pomodorosUntilLong: 4 }
    case 'deep_work':
      return { workMin: 50, shortBreakMin: 10, longBreakMin: 25, pomodorosUntilLong: 3 }
    case 'sprint':
      return { workMin: 15, shortBreakMin: 3, longBreakMin: 15, pomodorosUntilLong: 6 }
    case 'custom':
      return custom ?? { workMin: 25, shortBreakMin: 5, longBreakMin: 15, pomodorosUntilLong: 4 }
  }
}
