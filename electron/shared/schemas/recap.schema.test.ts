import { describe, expect, it } from 'vitest'

import { recapSummarySchema } from './recap.schema'

describe('recapSummarySchema', () => {
  it('parses a week summary', () => {
    const v = recapSummarySchema.parse({
      weekKey: '2026-W20',
      weekStartMs: 1,
      weekEndMs: 2,
      completionRatePct: 80,
      sessionsCompleted: 3,
      sessionsTotal: 5,
      topCategory: 'deep',
      worstDayLabel: 'Mon',
      reflectionWordCount: 120,
      dailyRates: [
        {
          dayKey: '2026-05-18',
          completionRatePct: 0.5,
          sessionsTotal: 2,
        },
      ],
      reflections: [
        {
          id: 'x',
          body: 'hello',
          createdAt: 10,
          taskTitle: 'Task',
        },
      ],
    })
    expect(v.weekKey).toContain('2026')
  })

  it('rejects non-numeric completion rate', () => {
    expect(() =>
      recapSummarySchema.parse({
        weekKey: '2026-W01',
        weekStartMs: 1,
        weekEndMs: 2,
        completionRatePct: '80',
        sessionsCompleted: 0,
        sessionsTotal: 0,
        topCategory: null,
        worstDayLabel: null,
        reflectionWordCount: 0,
        dailyRates: [],
        reflections: [],
      }),
    ).toThrow()
  })

  it('requires reflections array elements to match nested schema', () => {
    expect(() =>
      recapSummarySchema.parse({
        weekKey: 'w',
        weekStartMs: 1,
        weekEndMs: 2,
        completionRatePct: 0,
        sessionsCompleted: 0,
        sessionsTotal: 0,
        topCategory: null,
        worstDayLabel: null,
        reflectionWordCount: 0,
        dailyRates: [],
        reflections: [
          {
            id: 'x',
            body: 'a',
            createdAt: 1,
          },
        ],
      }),
    ).toThrow()
  })
})
