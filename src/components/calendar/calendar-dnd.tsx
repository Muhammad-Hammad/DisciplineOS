import type { DragEndEvent } from '@dnd-kit/core'
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import type { ReactElement, ReactNode } from 'react'

import type { CalendarEventDTO } from '@shared/api'

import { Calendar } from '@/components/calendar/calendar-namespace'

type DroppableDayProps = {
  dayStartMs: number
  cellKey: string
  children: ReactNode
}

function DroppableDay(props: DroppableDayProps): ReactElement {
  const droppable = useDroppable({ id: props.cellKey, data: { dayStartMs: props.dayStartMs } })
  return (
    <div
      ref={droppable.setNodeRef}
      className={`min-h-[5rem] rounded-md border border-zinc-800/80 bg-zinc-950/60 p-1 ${
        droppable.isOver ? 'ring-2 ring-indigo-400' : ''
      }`}
      aria-label="Calendar drop cell"
    >
      {props.children}
    </div>
  )
}

type DraggableEventTileProps = { event: CalendarEventDTO; onOpen: () => void }

function DraggableEventTile(props: DraggableEventTileProps): ReactElement {
  const d = useDraggable({ id: props.event.id, disabled: props.event.status !== 'upcoming' })
  const style =
    d.transform !== null
      ? { transform: `translate3d(${String(d.transform.x)}px, ${String(d.transform.y)}px,0)` }
      : undefined
  return (
    <div ref={d.setNodeRef} style={style} {...d.listeners} {...d.attributes} className="touch-none">
      <Calendar.EventTile event={props.event} onOpen={props.onOpen} />
    </div>
  )
}

export type MonthDndGridProps = {
  buildDayCellKey: (ms: number) => string
  dayStarts: readonly number[]
  eventsByDay: ReadonlyMap<number, CalendarEventDTO[]>
  onRescheduleTask: (taskId: string, nextStartMs: number) => void
  onOpenEvent: (ev: CalendarEventDTO) => void
}

function readDroppedDayMs(overPayload: unknown): number {
  if (overPayload === undefined || typeof overPayload !== 'object' || overPayload === null) {
    return Number.NaN
  }
  const raw: unknown = Reflect.get(overPayload, 'dayStartMs')
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : Number.NaN
}

/** Encapsulates @dnd-kit so the calendar route lazy-mounts the dependency graph. */
export default function CalendarDndMonthGrid(props: MonthDndGridProps): ReactElement {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  function onDragEnd(ev: DragEndEvent): void {
    const draggedId = typeof ev.active.id === 'string' ? ev.active.id : null
    const dropMs = readDroppedDayMs(ev.over?.data.current)

    if (draggedId === null || Number.isNaN(dropMs)) return


    props.onRescheduleTask(draggedId, dropMs)



  }




  return (
    <DndContext sensors={sensors} onDragEnd={(evt): void => onDragEnd(evt)}>
      <Calendar.Grid columns={7}>
        {props.dayStarts.map((ds) => (
          <DroppableDay key={props.buildDayCellKey(ds)} dayStartMs={ds} cellKey={props.buildDayCellKey(ds)}>
            <div className="mb-1 text-[11px] font-semibold text-zinc-500">
              {new Date(ds).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
            </div>
            {(props.eventsByDay.get(ds) ?? []).map((ev) => (
              <div key={ev.id} className="mb-1">
                <DraggableEventTile event={ev} onOpen={() => props.onOpenEvent(ev)} />
              </div>
            ))}
          </DroppableDay>
        ))}
      </Calendar.Grid>
    </DndContext>
  )
}
