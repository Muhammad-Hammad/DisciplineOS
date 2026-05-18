import { describe, expect, it } from 'vitest'

import {
  syncBatchWireSchema,
  syncConfigureSchema,
  syncResolvePayloadSchema,
  syncTableSchema,
} from './sync.schema'

describe('syncBatchWireSchema', () => {
  it('parses a push/pull wire batch', () => {
    const v = syncBatchWireSchema.parse({
      deviceId: 'dev',
      since: 0,
      rows: { tasks: [], sessions: [], reflections: [] },
    })
    expect(v.since).toBe(0)
  })

  it('rejects non-object rows', () => {
    expect(() =>
      syncBatchWireSchema.parse({
        deviceId: 'd',
        since: 0,
        rows: [],
      }),
    ).toThrow()
  })

  it('keeps unknown keys out of strict mode — z.record passes through row objects', () => {
    const v = syncBatchWireSchema.parse({
      deviceId: 'd',
      since: 1,
      rows: {
        tasks: [{ id: 'x', title: 't' }],
        sessions: [],
        reflections: [],
      },
    })
    expect(v.rows.tasks[0]?.['title']).toBe('t')
  })
})

describe('syncConfigureSchema', () => {
  it('requires HTTPS for enabled REST provider', () => {
    const res = syncConfigureSchema.safeParse({
      syncEnabled: true,
      provider: 'rest',
      restEndpoint: 'http://evil.test/api',
      restToken: null,
    })
    expect(res.success).toBe(false)
  })

  it('allows disabled sync with loose fields', () => {
    const res = syncConfigureSchema.safeParse({
      syncEnabled: false,
      provider: 'none',
    })
    expect(res.success).toBe(true)
  })

  it('requires supabase url when enabling supabase', () => {
    const res = syncConfigureSchema.safeParse({
      syncEnabled: true,
      provider: 'supabase',
      supabaseUrl: null,
      supabaseAnonKey: 'k',
    })
    expect(res.success).toBe(false)
  })
})

describe('syncResolvePayloadSchema', () => {
  it('parses mine/theirs/merged resolutions', () => {
    expect(
      syncResolvePayloadSchema.parse({
        id: 'f1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        resolution: 'mine',
      }).resolution,
    ).toBe('mine')
    expect(
      syncResolvePayloadSchema.parse({
        id: 'f1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        resolution: { merged: { title: 'x' } },
      }).resolution,
    ).toEqual({ merged: { title: 'x' } })
  })

  it('rejects merged without object', () => {
    expect(() =>
      syncResolvePayloadSchema.parse({
        id: 'f1c0c0d1-2e4f-4d0c-9a2b-5c6d7e8f9a01',
        resolution: { merged: 'bad' },
      }),
    ).toThrow()
  })
})

describe('syncTableSchema', () => {
  it('only allows known tables', () => {
    expect(() => syncTableSchema.parse('users')).toThrow()
    expect(syncTableSchema.parse('tasks')).toBe('tasks')
  })
})
