import { createContext, useContext, type ReactElement, type ReactNode } from 'react'

import type { CalendarEventDTO } from '@shared/api'
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left.js'
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right.js'

import { Button } from '@/components/ui/button'

import { cn } from '@/lib/utils'

export type CalendarViewMode = 'month' | 'week' | 'day'

type CalendarChromeContextState = {
  view: CalendarViewMode
  anchorMs: number
  setAnchorMs: (ms: number) => void
  setView: (v: CalendarViewMode) => void
  selected: CalendarEventDTO | null
  setSelected: (ev: CalendarEventDTO | null) => void
}

const CalendarChromeContext = createContext<CalendarChromeContextState | undefined>(undefined)

function useChrome(): CalendarChromeContextState {
  const v = useContext(CalendarChromeContext)
  if (!v) throw new Error('Calendar compound tree requires Calendar.Root provider')
  return v
}

type RootProps = {
  anchorMs: number
  children: ReactNode
  selected: CalendarEventDTO | null
  setAnchorMs: (ms: number) => void
  setSelected: (ev: CalendarEventDTO | null) => void
  view: CalendarViewMode
  setView: (v: CalendarViewMode) => void
}

function Root(props: RootProps): ReactElement {
  const payload: CalendarChromeContextState = {
    anchorMs: props.anchorMs,
    setAnchorMs: props.setAnchorMs,
    selected: props.selected,
    setSelected: props.setSelected,
    view: props.view,
    setView: props.setView,
  }

  return <CalendarChromeContext.Provider value={payload}>{props.children}</CalendarChromeContext.Provider>
}

export type ToolbarProps = {
  onPrev: () => void
  onNext: () => void
  onToday: () => void
}

function Toolbar(props: ToolbarProps): ReactElement {
  const c = useChrome()
  const label =
    c.view === 'month'
      ? new Date(c.anchorMs).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : new Date(c.anchorMs).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          aria-label="Previous range"
          className="min-h-11 min-w-11 focus-ring"
          onClick={props.onPrev}
          size="icon"
          type="button"
          variant="outline"
        >
          <ChevronLeft aria-hidden className="h-5 w-5" />
        </Button>
        <Button className="min-h-11 focus-ring" onClick={props.onToday} type="button" variant="outline">
          Today
        </Button>
        <Button
          aria-label="Next range"
          className="min-h-11 min-w-11 focus-ring"
          onClick={props.onNext}
          size="icon"
          type="button"
          variant="outline"
        >
          <ChevronRight aria-hidden className="h-5 w-5" />
        </Button>
      </div>
      <div className="font-semibold text-indigo-200">{label}</div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant={c.view === 'month' ? 'secondary' : 'ghost'}
          className="min-h-11 min-w-11 px-4 focus-ring"
          onClick={() => c.setView('month')}
        >
          Month
        </Button>
        <Button
          type="button"
          variant={c.view === 'week' ? 'secondary' : 'ghost'}
          className="min-h-11 min-w-11 px-4 focus-ring"
          onClick={() => c.setView('week')}
        >
          Week
        </Button>
        <Button
          type="button"
          variant={c.view === 'day' ? 'secondary' : 'ghost'}
          className="min-h-11 min-w-11 px-4 focus-ring"
          onClick={() => c.setView('day')}
        >
          Day
        </Button>
      </div>
    </header>
  )
}

type GridProps = {
  columns: number
  children: ReactNode
}

function Grid(props: GridProps): ReactElement {
  const gridTemplateColumns = `repeat(${String(props.columns)}, minmax(0, 1fr))`
  return (
    <div className="grid gap-px rounded-lg bg-zinc-800 p-px" style={{ gridTemplateColumns }}>
      {props.children}
    </div>
  )
}

export type EventTileProps = {
  event: CalendarEventDTO
  onOpen: () => void
}

function EventTile(props: EventTileProps): ReactElement {
  const surface =
    props.event.status === 'upcoming'
      ? 'rounded border border-emerald-800/70 bg-emerald-950/30 px-2 py-1 text-left text-[11px] text-emerald-100'
      : 'rounded border border-zinc-700/80 bg-zinc-900 px-2 py-1 text-left text-[11px] text-zinc-200'

  return (
    <button
      type="button"
      onClick={() => props.onOpen()}
      className={cn(surface, 'w-full focus-ring')}
    >
      <div className="font-semibold leading-tight">{props.event.title}</div>
      <div className="text-[10px] text-zinc-400">{new Date(props.event.startsAt).toLocaleTimeString()}</div>
    </button>
  )
}

type DrawerProps = {
  open: boolean
  heading: ReactNode
  footer: ReactNode
  surface: ReactNode
  onOpenChange: (open: boolean) => void
}

function Drawer(props: DrawerProps): ReactElement {
  return (
    <section
      className={props.open ? '' : 'hidden'}
      aria-hidden={props.open ? false : true}
      aria-label="Calendar task drawer"
    >
      <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/55 p-4">
        <div className="text-sm font-semibold text-zinc-100">{props.heading}</div>
        {props.surface}
        <footer className="flex flex-wrap gap-2">{props.footer}</footer>
      </div>
    </section>
  )
}

type TimeIndicatorProps = {
  nowMs: number
}

function TimeIndicator(props: TimeIndicatorProps): ReactElement {
  return (
    <div className="text-[11px] font-medium text-indigo-300 motion-reduce:opacity-95" aria-live="polite">
      Now · {new Date(props.nowMs).toLocaleTimeString()}
    </div>
  )
}

export const Calendar = {
  Root,
  Toolbar,
  Grid,
  EventTile,
  Drawer,
  TimeIndicator,
}
