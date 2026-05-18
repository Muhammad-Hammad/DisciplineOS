import { Suspense, lazy, useEffect, useMemo, useState, type ReactElement } from 'react'

import type { CalendarEventDTO } from '@shared/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { CalendarViewMode } from '@/components/calendar/calendar-namespace'
import { Calendar } from '@/components/calendar/calendar-namespace'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { eachDayOfInterval, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns'

const LazyMonthGrid = lazy(async () => import('@/components/calendar/calendar-dnd'))

function startLocalMidnightMs(ms: number): number {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function boundsFor(view: CalendarViewMode, anchor: number): { fromMs: number; toMs: number } {
  const pivot = new Date(anchor)
  if (view === 'day') {
    const s = startLocalMidnightMs(anchor)
    return { fromMs: s, toMs: s + 86_400_000 }
  }
  if (view === 'week') {
    const start = startOfWeek(pivot, { weekStartsOn: 1 })
    const sm = start.getTime()
    return { fromMs: sm, toMs: sm + 7 * 86_400_000 }
  }
  const monthStart = startOfMonth(pivot)
  const monthEnd = endOfMonth(pivot)
  const spanStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const spanEnd = endOfWeek(monthEnd, { weekStartsOn: 1 }).getTime() + 86_400_000
  return { fromMs: spanStart.getTime(), toMs: spanEnd }
}

function monthSkeletonDays(anchor: number): readonly number[] {
  const pivot = startOfMonth(new Date(anchor))
  const spanStart = startOfWeek(pivot, { weekStartsOn: 1 })
  const spanEnd = endOfWeek(endOfMonth(pivot), { weekStartsOn: 1 })
  return eachDayOfInterval({ start: spanStart, end: spanEnd }).map((day) => day.getTime())
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function datetimeLocal(ms: number): string {
  const dt = new Date(ms)
  return `${String(dt.getFullYear())}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`
}

export default function CalendarPage(): ReactElement {
  const qc = useQueryClient()
  const [view, setView] = useState<CalendarViewMode>('month')
  const [anchor, setAnchor] = useState<number>(() => Date.now())
  const [selected, setSelected] = useState<CalendarEventDTO | null>(null)
  const [draft, setDraft] = useState('')
  const [seriesTab, setSeriesTab] = useState<'occurrence' | 'series'>('occurrence')

  useEffect(() => {
    setDraft(selected === null ? '' : datetimeLocal(selected.startsAt))
  }, [selected])

  useEffect(() => {
    setSeriesTab('occurrence')
  }, [selected?.id])

  const bounds = useMemo(() => boundsFor(view, anchor), [view, anchor])
  const events = useQuery({
    queryKey: ['calendar', 'range', bounds.fromMs, bounds.toMs],
    queryFn: (): Promise<CalendarEventDTO[]> =>
      window.api.calendar.range({ fromMs: bounds.fromMs, toMs: bounds.toMs }),
  })

  const reschedule = useMutation({
    mutationFn: (payload: { taskId: string; startsAtMs: number }) =>
      window.api.calendar.reschedule(payload),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['calendar'] })
      void qc.invalidateQueries({ queryKey: ['tasks', 'today'] })
    },
  })

  const editSeries = useMutation({
    mutationFn: (payload: { parentId: string; patch: Partial<{ startsAt: number }> }) =>
      window.api.task.editSeries(payload),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['calendar'] })
      void qc.invalidateQueries({ queryKey: ['tasks', 'today'] })
    },
  })

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEventDTO[]>()
    for (const ev of events.data ?? []) {
      const bucket = startLocalMidnightMs(ev.startsAt)
      map.set(bucket, [...(map.get(bucket) ?? []), ev])
    }
    map.forEach((xs) => {
      xs.sort((a, b) => a.startsAt - b.startsAt)
    })
    return map
  }, [events.data])

  const monthDays = useMemo(() => monthSkeletonDays(anchor), [anchor])

  function onPrev(): void {
    const next = new Date(anchor)
    if (view === 'month') next.setMonth(next.getMonth() - 1)
    else if (view === 'week') next.setDate(next.getDate() - 7)
    else next.setDate(next.getDate() - 1)
    setAnchor(next.getTime())
  }

  function onNext(): void {
    const next = new Date(anchor)
    if (view === 'month') next.setMonth(next.getMonth() + 1)
    else if (view === 'week') next.setDate(next.getDate() + 7)
    else next.setDate(next.getDate() + 1)
    setAnchor(next.getTime())
  }

  function applyDayPreserve(taskId: string, dayStartMs: number): void {
    const hit = (events.data ?? []).find((row) => row.id === taskId)
    if (hit === undefined) return
    const old = new Date(hit.startsAt)
    const neu = new Date(dayStartMs)
    neu.setHours(old.getHours(), old.getMinutes(), 0, 0)
    reschedule.mutate({ taskId, startsAtMs: neu.getTime() })
  }

  function persistSchedule(): void {
    if (selected === null) return
    const ms = Date.parse(draft)
    if (Number.isNaN(ms)) return
    const parentId = selected.parentRecurringId
    if (seriesTab === 'series' && parentId !== null && parentId.length > 0) {
      editSeries.mutate({ parentId, patch: { startsAt: ms } })
    } else {
      reschedule.mutate({ taskId: selected.id, startsAtMs: ms })
    }
    setSelected(null)
  }

  return (
    <div className="flex min-h-screen flex-col gap-4 bg-zinc-950 p-6 text-zinc-50">
      <nav className="flex flex-wrap gap-3 text-sm text-zinc-300">
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/">Dashboard</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/add">Add</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/analytics">Analytics</Link>
        </Button>
      </nav>

      <Calendar.Root
        anchorMs={anchor}
        selected={selected}
        setAnchorMs={setAnchor}
        setSelected={setSelected}
        view={view}
        setView={setView}
      >
        <Calendar.Toolbar onNext={onNext} onPrev={onPrev} onToday={() => setAnchor(Date.now())} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="space-y-3">
            {view === 'month' ? (
              <Suspense
                fallback={(
                  <div className="rounded-xl border border-zinc-800 p-8 text-xs text-zinc-500">
                    Loading drag helpers…
                  </div>
                )}
              >
                <LazyMonthGrid
                  buildDayCellKey={(ms) => `day-${String(ms)}`}
                  dayStarts={monthDays}
                  eventsByDay={eventsByDay}
                  onOpenEvent={(task) => {
                    setSelected(task)
                  }}
                  onRescheduleTask={(taskId, ms) => applyDayPreserve(taskId, ms)}
                />
              </Suspense>
            ) : (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-3">
                <Calendar.TimeIndicator nowMs={Date.now()} />
                <div className="mt-3 space-y-2">
                  {[...(events.data ?? [])]
                    .sort((a, b) => a.startsAt - b.startsAt)
                    .map((task) => (
                      <Calendar.EventTile
                        event={task}
                        key={task.id}
                        onOpen={() => {
                          setSelected(task)
                        }}
                      />
                    ))}
                  {events.isPending ? (
                    <p className="text-xs text-zinc-500">Fetching…</p>
                  ) : (events.data?.length ?? 0) === 0 ? (
                    <p className="text-xs text-zinc-500">No events in window.</p>
                  ) : null}
                </div>
              </div>
            )}
          </section>

          <Calendar.Drawer
            footer={
              <div className="flex gap-2">
                <Button
                  className="min-h-11"
                  disabled={selected === null}
                  onClick={() => setSelected(null)}
                  type="button"
                  variant="outline"
                >
                  Close
                </Button>
                <Button className="min-h-11" disabled={selected === null} onClick={persistSchedule} type="button">
                  Save schedule
                </Button>
              </div>
            }
            heading={
              selected === null ? (
                ''
              ) : (
                <>
                  {/* Recurrence editing branches for materialized children */}
                  <span className="text-sm font-semibold text-zinc-100">{selected.title}</span>
                </>
              )
            }
            open={selected !== null}
            onOpenChange={(open): void => {
              if (!open) setSelected(null)
            }}
            surface={
              <div className="space-y-4">
                {selected?.parentRecurringId ? (
                  <Tabs
                    onValueChange={(v): void => setSeriesTab(v === 'series' ? 'series' : 'occurrence')}
                    value={seriesTab}
                  >
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger className="min-h-11" type="button" value="occurrence">
                        Edit this occurrence
                      </TabsTrigger>
                      <TabsTrigger className="min-h-11" type="button" value="series">
                        Edit series
                      </TabsTrigger>
                    </TabsList>
                    <TabsContent className="text-xs leading-relaxed text-zinc-500" value="occurrence">
                      Only this occurrence is moved; sibling copies stay anchored to the series rule.
                    </TabsContent>
                    <TabsContent className="text-xs leading-relaxed text-zinc-500" value="series">
                      Updates the template and removes future queued copies so the scheduler rebuilds them.
                    </TabsContent>
                  </Tabs>
                ) : null}
                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-zinc-400" htmlFor="cal-draft">
                    Reschedule
                  </label>
                  <input
                    aria-label="Reschedule date and time"
                    className="focus-ring mt-1 min-h-11 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2 py-2 text-sm disabled:opacity-40"
                    disabled={selected === null}
                    id="cal-draft"
                    onChange={(evt) => setDraft(evt.target.value)}
                    type="datetime-local"
                    value={draft}
                  />
                </div>
              </div>
            }
          />
        </div>
      </Calendar.Root>
    </div>
  )
}