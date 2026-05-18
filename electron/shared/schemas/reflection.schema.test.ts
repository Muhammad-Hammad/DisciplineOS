import { describe, expect, it } from 'vitest'

import { reflectionSchema } from './reflection.schema'

describe('reflectionSchema', () => {
  it('accepts a submitted reflection', () => {
    const v = reflectionSchema.parse({
      id: 'e1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      sessionId: 'c1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      body: 'Notes',
      status: 'submitted',
      createdAt: 50,
    })
    expect(v.body).toBe('Notes')
  })

  it('rejects unknown status', () => {
    expect(() =>
      reflectionSchema.parse({
        id: 'e1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        sessionId: 'c1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        body: null,
        status: 'draft',
        createdAt: 1,
      }),
    ).toThrow()
  })

  it('allows null body for capture placeholders', () => {
    const v = reflectionSchema.parse({
      id: 'e1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      sessionId: 'c1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      taskId: 'd1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
      body: null,
      status: 'no-response',
      createdAt: 1,
    })
    expect(v.status).toBe('no-response')
  })
})
