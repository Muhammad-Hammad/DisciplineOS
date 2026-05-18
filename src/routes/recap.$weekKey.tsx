import type { ReactElement } from 'react'
import { lazy, Suspense } from 'react'

import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'

const RecapSparkline = lazy(async () => import('@/components/recap/RecapSparkline'))

const WEEK_KEY_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/

export default function RecapPage(): ReactElement {
  const params = useParams({ strict: false })
  const weekKey = typeof params.weekKey === 'string' ? params.weekKey.trim() : ''
  const validKey = WEEK_KEY_REGEX.test(weekKey)

  const recap = useQuery({
    enabled: validKey,
    queryKey: ['recap', weekKey],
    queryFn: () => window.api.recap.get(weekKey),
  })

  const data = recap.data

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 bg-black px-6 py-12 text-zinc-50">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.34em] text-indigo-200">Weekly recap</p>
        <h1 className="text-4xl font-semibold text-white">Week&nbsp;{weekKey}</h1>
        <p className="text-sm text-zinc-400">
          Rolling seven-day window anchored to when the recap was generated.
        </p>
      </header>

      {!validKey ? (
        <p className="text-sm text-red-400">Invalid week identifier.</p>
      ) : null}
      {recap.isPending || recap.isFetching ? (
        <p className="text-sm text-zinc-400" role="status">
          Loading recap…
        </p>
      ) : data === null || data === undefined ? (
        <p className="text-sm text-zinc-400" role="status">
          No recap has been stored for this week key yet. The Sunday 18:00 job will populate it
          automatically.
        </p>
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-black/85 to-indigo-950/55 p-6">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Completion rate</p>
            <p className="mt-2 text-5xl font-semibold text-white tabular-nums">
              {data.completionRatePct}
              <span className="text-2xl text-zinc-400">%</span>
            </p>
            <p className="mt-2 text-sm text-zinc-400">
              {data.sessionsCompleted} completed of {data.sessionsTotal} focused sessions in the
              window.
            </p>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-5">
            <p className="text-sm font-medium text-zinc-200">Daily completion</p>
            <div className="mt-3">
              <Suspense
                fallback={<p className="text-xs text-zinc-500">Loading chart…</p>}
              >
                <RecapSparkline points={data.dailyRates} />
              </Suspense>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Top category</p>
              <p className="mt-2 text-lg text-zinc-100">{data.topCategory ?? '—'}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Hardest day</p>
              <p className="mt-2 text-lg text-zinc-100">{data.worstDayLabel ?? '—'}</p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 sm:col-span-2">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Reflection volume</p>
              <p className="mt-2 text-lg text-zinc-100 tabular-nums">
                {data.reflectionWordCount} words
              </p>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
            <h2 className="text-sm font-semibold text-zinc-200">Reflections this week</h2>
            <ul className="mt-3 space-y-3 text-sm text-zinc-300">
              {data.reflections.length === 0 ? (
                <li className="text-zinc-500">No reflections captured in this window.</li>
              ) : (
                data.reflections.map((r) => (
                  <li className="border-t border-zinc-800 pt-3 first:border-t-0 first:pt-0" key={r.id}>
                    <p className="text-xs text-zinc-500">
                      {r.taskTitle} · {new Date(r.createdAt).toLocaleString()}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-zinc-200">
                      {r.body === null || r.body.trim().length === 0 ? '—' : r.body}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </section>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button asChild className="min-h-11" variant="default">
          <Link to="/">Back to dashboard</Link>
        </Button>
        <Button asChild className="min-h-11" variant="outline">
          <Link to="/analytics">Open analytics</Link>
        </Button>
      </div>
    </main>
  )
}
