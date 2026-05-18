import { describe, expect, it } from 'vitest'

import { jsonImportEnvelopeSchema } from './import.schema'

describe('jsonImportEnvelopeSchema', () => {
  it('parses a minimal envelope', () => {
    const v = jsonImportEnvelopeSchema.parse({
      version: 0,
      tasks: [{ title: 'A', startsAt: 1, durationMin: 5 }],
    })
    expect(v.version).toBe(0)
  })

  it('rejects negative version', () => {
    expect(() =>
      jsonImportEnvelopeSchema.parse({
        version: -1,
        tasks: [],
      }),
    ).toThrow()
  })

  it('rejects duplicate task titles only at importer merge level — schema allows many tasks', () => {
    const v = jsonImportEnvelopeSchema.parse({
      version: 1,
      tasks: [
        { title: 'Dup', startsAt: 1, durationMin: 1 },
        { title: 'Dup', startsAt: 2, durationMin: 1 },
      ],
    })
    expect(v.tasks).toHaveLength(2)
  })
})
