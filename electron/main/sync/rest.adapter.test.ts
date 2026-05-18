import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SyncBatch } from './SyncAdapter'
import { createRestSyncAdapter } from './rest.adapter'

describe('createRestSyncAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('POSTs JSON to /sync/push with Authorization when token set', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, conflicts: [] }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const adapter = createRestSyncAdapter('https://sync.example/app/', 'secret')
    const batch: SyncBatch = {
      deviceId: 'dev-1',
      since: 0,
      rows: { tasks: [], sessions: [], reflections: [] },
    }
    await adapter.push(batch)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const tuple = fetchMock.mock.calls[0] as [string, RequestInit]
    const [url, init] = tuple
    expect(url).toBe('https://sync.example/app/sync/push')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer secret')
    expect(init.body).toBe(JSON.stringify(batch))
  })

  it('GETs /sync/pull with since and deviceId query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          deviceId: 'remote',
          since: 0,
          rows: { tasks: [], sessions: [], reflections: [] },
        }),
        { status: 200 },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const adapter = createRestSyncAdapter('https://sync.example/app', null)
    await adapter.pull({ since: 42, deviceId: "d'1" })

    const tuplePull = fetchMock.mock.calls[0] as [string, RequestInit]
    const [url, init] = tuplePull
    expect(url).toContain('https://sync.example/app/sync/pull?')
    expect(url).toContain('since=42')
    expect(url).toContain('deviceId=d%271')
    expect(init.method).toBe('GET')
  })
})
