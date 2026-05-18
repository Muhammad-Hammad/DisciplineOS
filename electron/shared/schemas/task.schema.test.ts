import { describe, expect, it } from 'vitest'

import { createTaskInputSchema, taskSchema } from './task.schema'

describe('taskSchema', () => {
  it('parses a complete persisted task row', () => {
    const v = taskSchema.parse({
      id: 'b1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      title: "O'Reilly",
      startsAt: 1,
      durationMin: 25,
      status: 'upcoming',
      category: null,
      priority: 3,
      workMin: 25,
      shortBreakMin: 5,
      longBreakMin: 15,
      pomodorosUntilLong: 4,
      currentPomodoroIndex: 0,
      pausedSeconds: 0,
      repeatRule: null,
      parentRecurringId: null,
      dirty: false,
      updatedAt: null,
      reflectionRequired: false,
    })
    expect(v.title).toContain("O'")
  })

  it('rejects priority outside 1–5', () => {
    expect(() =>
      taskSchema.parse({
        id: 'b1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        title: 'x',
        startsAt: 1,
        durationMin: 1,
        status: 'upcoming',
        category: null,
        priority: 9,
        workMin: 1,
        shortBreakMin: 0,
        longBreakMin: 1,
        pomodorosUntilLong: 1,
        currentPomodoroIndex: 0,
        pausedSeconds: 0,
        repeatRule: null,
        parentRecurringId: null,
        dirty: false,
        updatedAt: null,
        reflectionRequired: false,
      }),
    ).toThrow()
  })

  it('rejects empty title', () => {
    expect(() =>
      createTaskInputSchema.parse({
        title: '',
        startsAt: 1,
        durationMin: 1,
      }),
    ).toThrow()
  })
})
