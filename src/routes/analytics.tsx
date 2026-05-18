import type { ReflectionDTO } from '@shared/schemas/reflection.schema'

import type { ChangeEvent, ReactElement } from 'react'
import { Suspense, lazy, useDeferredValue, useEffect, useRef, useState } from 'react'

import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { useVirtualizer } from '@tanstack/react-virtual'

import { Button } from '@/components/ui/button'
import { FOCUS_REFLECTION_SEARCH_EVENT } from '@/lib/discipline-events'
import { toast } from 'sonner'

const LazyCharts = lazy(async () => import('@/routes/analytics-charts'))

export default function AnalyticsPage(): ReactElement {
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)

  const summary = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: () => window.api.analytics.summary(),
  })

  const buckets = useQuery({
    queryKey: ['analytics', 'heatmap', 6],
    queryFn: () => window.api.analytics.heatmap(6),
  })

  const categories = useQuery({
    queryKey: ['analytics', 'categories', 6],
    queryFn: () => window.api.analytics.categoryBreakdown(6),
  })

  const reflections = useQuery({
    queryKey: ['analytics', 'reflections', deferred],
    queryFn: (): Promise<{ items: ReflectionDTO[]; nextCursor: number | null }> =>
      window.api.analytics.reflections({
        cursor: null,
        limit: 240,
        query: deferred,
      }),
  })

  const parentRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handler = (): void => {
      const el = searchRef.current
      if (el !== null) {
        el.focus()
        el.select()
      }
    }
    window.addEventListener(FOCUS_REFLECTION_SEARCH_EVENT, handler)
    return (): void => {
      window.removeEventListener(FOCUS_REFLECTION_SEARCH_EVENT, handler)
    }
  }, [])

  const items = reflections.data?.items ?? []

  const rowVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (): number => 108,
    overscan: 8,
    getItemKey: (index: number) => items[index]?.id ?? String(index),

  })

  async function exportReflectionsCsv(): Promise<void> {
    const destination = await window.api.system.showSaveDialog({
      defaultPath: 'reflections-export.csv',
      filters: [{ name: 'Comma separated', extensions: ['csv'] }],
    })

    if (destination === null) return

    const res = await window.api.analytics.exportCsv({ filePath: destination })

    if (res.ok) {
      toast.success('Reflections exported.')
    } else {
      toast.error(res.error ?? 'Export failed.')
    }

  }



  function onReflectionFilterChange(evt: ChangeEvent<HTMLInputElement>): void {

    setQuery(evt.target.value)

  }



  return (

    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-6 text-zinc-50">
      <header className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h1 className="text-xl font-semibold tracking-tight text-indigo-200">Analytics</h1>


          <p className="text-sm text-zinc-400">

            Charts are code-split behind Suspense — reflections filtering is intentionally deferred.



          </p>

        </div>




        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11" variant="outline">
            <Link to="/">Dashboard</Link>


          </Button>

          <Button asChild className="min-h-11" variant="outline">
            <Link to="/calendar">Calendar</Link>



          </Button>





          <Button className="min-h-11" type="button" variant="outline" onClick={() => void exportReflectionsCsv()}>




            CSV export


          </Button>






        </div>




      </header>






      <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/70 to-black/40 px-6 py-5">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.35em] text-zinc-500">today pulse</h2>



        <div className="mt-3 grid gap-4 md:grid-cols-3">
          <figure className="rounded-xl border border-indigo-500/35 bg-black/65 p-4">
            <figcaption className="text-xs uppercase text-indigo-200">Pomo closes</figcaption>
            <p className="mt-4 text-3xl font-semibold text-white tabular-nums">{summary.data?.completedPomodoros ?? '—'}
            </p>
          </figure>
          <figure className="rounded-xl border border-indigo-500/35 bg-black/65 p-4">

            <figcaption className="text-xs uppercase text-indigo-200">Tasks released</figcaption>
            <p className="mt-4 text-3xl font-semibold text-white tabular-nums">
              {summary.data?.completedTasks ?? '—'}
            </p>
          </figure>
          <figure className="rounded-xl border border-indigo-500/35 bg-black/65 p-4">
            <figcaption className="text-xs uppercase text-indigo-200">Minutes earned</figcaption>
            <p className="mt-4 text-3xl font-semibold text-white tabular-nums">
              {summary.data?.minutesWorked ?? '—'}
            </p>
          </figure>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="rounded-xl border border-dashed border-indigo-500/50 px-8 py-12 text-xs text-indigo-100">

            Bringing Recharts aboard…




          </div>

        }







      >
        {buckets.data !== undefined && categories.data !== undefined ? (
          <LazyCharts buckets={buckets.data} categories={categories.data} />
        ) : buckets.isFetching ? (
          <p className="text-xs text-zinc-500">Preparing analytic surfaces…</p>
        ) : (
          ''

        )}
      </Suspense>




      <section className="rounded-2xl border border-zinc-800 bg-black/65 p-4">
        <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">

          <div>


            <h2 className="text-lg font-semibold text-white">Reflections</h2>
            <label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="reflection-search">
              Deferred body search
            </label>
            <input
              ref={searchRef}
              id="reflection-search"
              aria-describedby="reflection-search-hint"
              className="focus-ring mt-2 min-h-11 w-full max-w-xl rounded-lg border border-zinc-900 bg-black/85 px-3 text-sm placeholder:text-zinc-600"
              onChange={(evt) => {

                onReflectionFilterChange(evt)
              }}

              spellCheck={false}
              placeholder="needle in haystack"


              type="search"
              autoComplete="off"
              value={query}
            />
            <p className="mt-2 max-w-xl text-[11px] leading-relaxed text-zinc-600" id="reflection-search-hint">
              Searching waits for composer idle hooks so high-frequency keystrokes skip redundant IPC round trips.




            </p>

          </div>
          <p className="text-[11px] text-zinc-500">
            {items.length.toString()} hit{items.length === 1 ? '' : 's'} virtualized.



          </p>






        </div>




        <div

          aria-label="Reflection log"

          aria-live="polite"

          aria-relevant="additions"


          aria-busy={reflections.isFetching}
          role="presentation"
          style={{ overflow: 'auto', maxHeight: '28rem' }}
          ref={parentRef}




        >
          <div
            aria-hidden




            role="presentation"
            style={{
              height: rowVirtualizer.getTotalSize(),
              width: '100%',
              position: 'relative',

            }}
          >


            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              if (virtualRow.index >= items.length) {
                return null
              }


              const entry = items[virtualRow.index]


              const bodyText = entry.body ?? '—'


              const meta = `${new Date(entry.createdAt).toLocaleString()} • ${entry.status}`


              return (
                <div
                  aria-label={`reflection ${meta}`}
                  className="absolute left-0 right-0 border-b border-zinc-950/85 px-2 py-2 text-[13px] text-zinc-100"
                  key={virtualRow.key}
                  style={{
                    height: `${String(virtualRow.size)}px`,
                    transform: `translateY(${virtualRow.start.toString()}px)`,
                  }}
                  data-index={virtualRow.index}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-600">{meta}</div>
                  <p className="mt-3 line-clamp-3">{bodyText}</p>
                </div>
              )


            })}
          </div>



        </div>




      </section>




    </div>






  )


}
