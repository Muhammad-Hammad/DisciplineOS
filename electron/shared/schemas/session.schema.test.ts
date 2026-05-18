import { describe, expect, it } from 'vitest'

import { taskSessionSchema } from './session.schema'

describe('taskSessionSchema', () => {
  it('accepts an in-progress work session', () => {
    const v = taskSessionSchema.parse({
      id: 'c1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      kind: 'work',
      startedAt: 100,
      endedAt: null,
      status: 'in_progress',
      notificationSentAt: 100,
    })
    expect(v.kind).toBe('work')
  })

  it('rejects unknown session status string', () => {
    expect(() =>
      taskSessionSchema.parse({
        id: 'c1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        kind: 'work',
        startedAt: 1,
        endedAt: null,
        status: 'running',
        notificationSentAt: null,
      }),
    ).toThrow()
  })

  it('enforces UUID shape for ids', () => {
    expect(() =>
      taskSessionSchema.parse({
        id: 'not-uuid',
        taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        kind: 'work',
        startedAt: 1,
        endedAt: null,
        status: 'in_progress',
        notificationSentAt: null,
      }),
    ).toThrow()
  })
})
