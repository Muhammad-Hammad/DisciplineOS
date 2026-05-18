import { describe, expect, it } from 'vitest'

import { dryRunJsonEnvelope } from './json.importer'

describe('dryRunJsonEnvelope', () => {
  it('accepts a valid envelope', () => {
    const payload = {
      version: 1,
      tasks: [
        {
          title: 'Read',
          startsAt: 1_700_000_000_000,
          durationMin: 25,
          priority: 3,
        },
      ],
    }
    const res = dryRunJsonEnvelope(JSON.stringify(payload), 'tasks.json')
    expect(res.ok).toBe(true)
    expect(res.parsed).toHaveLength(1)
    expect(res.errors).toHaveLength(0)
  })

  it('surfaces bad date type as a JSON-path diagnostic', () => {
    const payload = {
      version: 1,
      tasks: [
        {
          title: 'Bad date',
          startsAt: 'not-a-number',
          durationMin: 10,
        },
      ],
    }
    const res = dryRunJsonEnvelope(JSON.stringify(payload), 'bad.json')
    expect(res.ok).toBe(false)
    expect(res.errors[0]?.path).toMatch(/tasks/)
    expect(res.errors[0]?.message.length).toBeGreaterThan(0)
  })

  it('rejects a task missing a required field', () => {
    const payload = {
      version: 1,
      tasks: [{ startsAt: 1, durationMin: 5 }],
    }
    const res = dryRunJsonEnvelope(JSON.stringify(payload), 'missing.json')
    expect(res.ok).toBe(false)
    expect(res.errors.length).toBeGreaterThan(0)
  })

  it('rejects duration when provided as a string', () => {
    const payload = {
      version: 1,
      tasks: [
        {
          title: 'Dur',
          startsAt: 1,
          durationMin: '25',
        },
      ],
    }
    const res = dryRunJsonEnvelope(JSON.stringify(payload), 'dur.json')
    expect(res.ok).toBe(false)
    expect(res.errors[0]?.path.toLowerCase()).toContain('duration')
  })
})
