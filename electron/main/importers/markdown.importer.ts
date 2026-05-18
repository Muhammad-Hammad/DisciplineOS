import { parse as parseDateTime } from 'date-fns'

import type { SQLiteDatabase } from '../db/sqlite'

import type { ImportDryRunResultDTO } from '../../shared/schemas/import.schema'
import type { CreateTaskInputDTO } from '../../shared/schemas/task.schema'

import { upsertTask } from '../db/repositories/tasks'

const SECTION_HEADER_RE = /^##\s*(\d{4}-\d{2}-\d{2})\b/
const TASK_LINE_RE = /^(\s*)(?:[-*]|\d+\.)\s*(?:\[[ xX]\]?\s*)?(\d{1,2}:\d{2})\s+(.+)$/
const WSB_RE = /^(\d+)\s*\/\s*(\d+)\s*[x×]\s*(\d+)$/i

function lineErr(
  line: number,
  message: string,
  fixHint: string,
): ImportDryRunResultDTO['errors'][0] {
  return { line, path: `line:${String(line)}`, message, fixHint }
}

function clampPriority(raw: number): number {
  if (!Number.isFinite(raw)) return 3
  return Math.min(5, Math.max(1, Math.floor(raw)))
}

function parseMetaBlock(
  innerRaw: string,
  lineNo: number,
):
  | {
      meta: {
        durationMin: number
        workMin: number
        shortBreakMin: number
        longBreakMin: number
        pomodorosUntilLong: number
      }
    }
  | { err: ImportDryRunResultDTO['errors'][0] } {
  let durationMin = 25
  const workMinDefault = 25
  const shortBreakMinDefault = 5
  const longBreakMin = 15
  let pomodorosUntilLong = 4

  const chunks = innerRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  if (chunks.length === 0) {
    return { err: lineErr(lineNo, 'Empty parentheses block.', 'Use (25min, 25/5×4).') }
  }

  const first = chunks[0] ?? ''
  const durMatch = /\b(\d+)\s*min\b/i.exec(first)?.[1] ?? /^(\d+)$/.exec(first)?.[1]
  if (durMatch === undefined) {
    return {
      err: lineErr(
        lineNo,
        `Could not parse duration from "${first}".`,
        'Start with NNmin such as (25min) or shorthand (25).',
      ),
    }
  }
  durationMin = Number.parseInt(durMatch, 10)
  if (!Number.isFinite(durationMin) || durationMin <= 0) {
    return { err: lineErr(lineNo, 'durationMin must be a positive integer.', 'Use integers like (25min).') }
  }

  let workMin = workMinDefault
  let shortBreakMin = shortBreakMinDefault
  if (chunks.length > 1) {
    const second = chunks[1] ?? ''
    const wm = WSB_RE.exec(second)
    if (wm === null) {
      return {
        err: lineErr(
          lineNo,
          `Ambiguous pomodoro tail "${second}".`,
          'After the comma use work/short×count such as 25/5×4.',
        ),
      }
    }

    const gWork = wm[1]
    const gShort = wm[2]
    const gUntil = wm[3]
    workMin = Number.parseInt(gWork, 10)
    shortBreakMin = Number.parseInt(gShort, 10)
    pomodorosUntilLong = Number.parseInt(gUntil, 10)

    const bad =
      Number.isNaN(workMin) ||
      Number.isNaN(shortBreakMin) ||
      Number.isNaN(pomodorosUntilLong) ||
      workMin <= 0 ||
      shortBreakMin < 0 ||
      pomodorosUntilLong <= 0
    if (bad) {
      return {
        err: lineErr(lineNo, `Invalid pomodoro slice "${second}".`, 'Use work/short×count like 25/5×4.'),
      }
    }
  }

  return { meta: { durationMin, workMin, shortBreakMin, longBreakMin, pomodorosUntilLong } }
}

type TailOk = {
  title: string
  category: string | undefined
  priority: number
  durationMin: number
  workMin: number
  shortBreakMin: number
  longBreakMin: number
  pomodorosUntilLong: number
}

function stripTrailingTagAndPriority(raw: string): { body: string; category?: string; priority: number } {
  let s = raw.trim()
  let priority = 3
  let category: string | undefined

  for (let guard = 0; guard < 8; guard += 1) {
    let changed = false
    const catEnd = /\s+#([\w-]+)\s*$/.exec(s)
    if (catEnd !== null) {
      const tag = catEnd[1]
      if (tag.length > 0) {
        category = tag
        s = s.slice(0, catEnd.index).trim()
        changed = true
      }
    }

    const priEnd = /\s+!(\d)\s*$/.exec(s)
    if (priEnd !== null) {
      const lev = priEnd[1]
      if (lev.length > 0) {
        priority = clampPriority(Number.parseInt(lev, 10))
        s = s.slice(0, priEnd.index).trim()
        changed = true
      }
    }

    if (!changed) break
  }

  return { body: s, category, priority }
}

function dissectTail(rawTail: string, lineNo: number): TailOk | ImportDryRunResultDTO['errors'][0] {
  const peeled = stripTrailingTagAndPriority(rawTail)
  const s = peeled.body

  const open = s.lastIndexOf('(')
  const closed = open >= 0 && s.endsWith(')')
  if (closed && open >= 0) {
    const inner = s.slice(open + 1, -1).trim()
    const title = s.slice(0, open).trim()
    if (title.length === 0) {
      return lineErr(lineNo, 'Missing title before parentheses.', 'Use "- [ ] HH:MM Title (25min)".')
    }

    const meta = parseMetaBlock(inner, lineNo)
    if ('err' in meta) return meta.err

    const { meta: cfg } = meta
    return { title, category: peeled.category, priority: peeled.priority, ...cfg }
  }

  if (s.length === 0) return lineErr(lineNo, 'Title missing after time token.', 'Provide text after HH:MM.')

  return {
    title: s,
    category: peeled.category,
    priority: peeled.priority,
    durationMin: 25,
    workMin: 25,
    shortBreakMin: 5,
    longBreakMin: 15,
    pomodorosUntilLong: 4,
  }
}

function composeLocalStartsAt(
  dayISO: string,
  hhmm: string,
  lineNo: number,
): number | ImportDryRunResultDTO['errors'][0] {
  const dt = parseDateTime(`${dayISO} ${hhmm}`, 'yyyy-MM-dd HH:mm', new Date())
  const ms = dt.getTime()
  if (Number.isNaN(ms)) {
    return lineErr(lineNo, `Invalid datetime ${dayISO} ${hhmm}.`, 'Use 24h HH:MM with a valid calendar day.')
  }
  return ms
}

/** Dry-run markdown importer with line-accurate diagnostics. */
export function dryRunMarkdownDraft(text: string, pathLabel: string): ImportDryRunResultDTO {
  const errors: ImportDryRunResultDTO['errors'] = []
  const parsed: CreateTaskInputDTO[] = []

  if (text.trim().length === 0) {
    return { path: pathLabel, ok: true, parsed: [], errors: [] }
  }

  let currentDay: string | null = null
  let sawSection = false
  const lines = text.split(/\n/)

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i] ?? ''
    const ln = i + 1
    const trimmed = raw.trim()

    const header = SECTION_HEADER_RE.exec(trimmed)
    if (header !== null && header[1].length > 0) {
      currentDay = header[1]
      sawSection = true
      continue
    }

    if (trimmed.length === 0 || trimmed.startsWith('#')) continue

    const matched = TASK_LINE_RE.exec(raw)
    if (matched === null) continue

    const hhmm = matched[2]
    const tail = matched[3]

    if (currentDay === null) {
      errors.push(
        lineErr(
          ln,
          'Task line appears before any ## YYYY-MM-DD heading.',
          'Insert "## 2026-05-18" before checklist bullets.',
        ),
      )
      continue
    }

    const starts = composeLocalStartsAt(currentDay, hhmm, ln)
    if (typeof starts !== 'number') {
      errors.push(starts)
      continue
    }

    const dissected = dissectTail(tail, ln)
    if (!('title' in dissected)) {
      errors.push(dissected)
      continue
    }

    parsed.push({
      title: dissected.title,
      startsAt: starts,
      durationMin: dissected.durationMin,
      workMin: dissected.workMin,
      shortBreakMin: dissected.shortBreakMin,
      longBreakMin: dissected.longBreakMin,
      pomodorosUntilLong: dissected.pomodorosUntilLong,
      category: dissected.category,
      priority: dissected.priority,
      repeatRule: null,
    })
  }

  if (!sawSection && parsed.length === 0 && /\[[ xX]?\]/i.test(text) && /\d{1,2}:\d{2}/.test(text)) {
    errors.push({
      path: pathLabel,
      message: 'Detected time tokens inside checklists without a dated section.',
      fixHint: 'Add "## YYYY-MM-DD" headings to anchor each checklist day.',
    })
  }

  return { path: pathLabel, ok: errors.length === 0, parsed, errors }
}

export function ingestMarkdownTasks(db: SQLiteDatabase, tasks: readonly CreateTaskInputDTO[]): number {
  let count = 0
  for (const t of tasks) {
    upsertTask(db, t)
    count += 1
  }
  return count
}
