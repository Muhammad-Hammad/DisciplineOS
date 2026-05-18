import { describe, expect, it } from 'vitest'

import { dryRunMarkdownDraft } from './markdown.importer'

describe('dryRunMarkdownDraft', () => {
  it('parses a checklist line under a dated section', () => {
    const text = `
## 2026-05-18
- [ ]  09:30   Deep work block (25min, 25/5×4) #focus !4
`
    const res = dryRunMarkdownDraft(text, 'plan.md')
    expect(res.ok).toBe(true)
    expect(res.parsed).toHaveLength(1)
    expect(res.parsed[0]?.title).toContain('Deep work')
  })

  it('tolerates extra whitespace and still extracts HH:MM and tail', () => {
    const text = `
## 2026-05-18
  -    [ ]   14:00   Code review   (30min)   #eng   !2
`
    const res = dryRunMarkdownDraft(text, 'messy.md')
    expect(res.ok).toBe(true)
    expect(res.parsed[0]?.durationMin).toBe(30)
  })

  it('defaults pomodoro block when seconds are omitted from pomodoro tail', () => {
    const text = `
## 2026-05-20
- [ ] 10:00 Short task (15min) #x
`
    const res = dryRunMarkdownDraft(text, 'default.md')
    expect(res.ok).toBe(true)
    expect(res.parsed[0]?.shortBreakMin).toBe(5)
  })

  it('surfaces malformed pomodoro groups after the duration', () => {
    const text = `
## 2026-05-18
- [ ] 11:00 Bad tail (25min, garbage-here) #x
`
    const res = dryRunMarkdownDraft(text, 'badpomo.md')
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.message.toLowerCase().includes('ambiguous'))).toBe(true)
  })

  it('fails with a clear error when tasks appear before any date header', () => {
    const text = '- [ ] 09:00 Orphan line (25min)\n'
    const res = dryRunMarkdownDraft(text, 'orphan.md')
    expect(res.ok).toBe(false)
    expect(res.errors[0]?.message).toMatch(/heading/i)
  })
})
