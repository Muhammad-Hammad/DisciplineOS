import type { CategoryBreakdownDTO, HeatmapBucketDTO } from '@shared/api'

import type { ReactElement } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

type AnalyticsChartsProps = {
  buckets: readonly HeatmapBucketDTO[]
  categories: readonly CategoryBreakdownDTO[]
}

function padBucketLabel(dayMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(dayMs))
}

/** Bundles Recharts so the route can Suspense-mount the heavy subtree. */
export default function AnalyticsCharts(props: AnalyticsChartsProps): ReactElement {
  const rowData = [...props.buckets].sort((a, b) => a.dayMs - b.dayMs)
  const labelled = rowData.map((bucket) => ({
    ...bucket,
    label: padBucketLabel(bucket.dayMs),
  }))
  const maxMin = labelled.reduce<number>((carry, bucket) => Math.max(carry, bucket.minutesWorked), 1)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
        <h2 className="mb-2 text-sm font-semibold text-indigo-200">Work minutes by day</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart data={labelled}>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
              <XAxis color="#71717a" dataKey="label" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
              <YAxis stroke="#71717a" tick={{ fill: '#d4d4d8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ borderRadius: 8, borderColor: '#3f3f46', background: '#09090b' }}
                formatter={(minutes: number) => [`${String(minutes)} min`, 'focused work']}
                labelFormatter={(value: unknown) =>
                  typeof value === 'string' ? value : 'session heat'
                }
              />
              <Bar dataKey="minutesWorked">
                {labelled.map((entry) => {
                  const alpha = Math.max(20, Math.round((entry.minutesWorked / maxMin) * 255))
                  return <Cell key={entry.dayMs} fill={`rgb(129 140 248 / ${String(alpha)}%)`} />
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
        <h2 className="mb-2 text-sm font-semibold text-indigo-200">Rolling trend</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart data={labelled}>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
              <XAxis color="#71717a" dataKey="label" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
              <YAxis stroke="#71717a" tick={{ fill: '#d4d4d8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ borderRadius: 8, borderColor: '#3f3f46', background: '#09090b' }}
                formatter={(minutes: number) => [`${String(minutes)} min`, 'focused work']}
              />
              <Legend />
              <Line
                stroke="#a855f7"
                strokeWidth={2}
                dataKey="minutesWorked"
                dot={false}
                name="Minutes"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3 lg:col-span-2">
        <h2 className="mb-2 text-sm font-semibold text-indigo-200">Category mix</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer height="100%" width="100%">
            <BarChart data={[...props.categories]} layout="vertical">
              <CartesianGrid horizontal={false} stroke="#27272a" strokeDasharray="3 3" />
              <XAxis stroke="#71717a" tick={{ fill: '#d4d4d8', fontSize: 11 }} type="number" />
              <YAxis
                dataKey="label"
                stroke="#71717a"
                tick={{ fill: '#a1a1aa', fontSize: 11 }}
                type="category"
              />
              <Tooltip
                formatter={(minutes: number) => `${String(minutes)} min`}
                contentStyle={{ borderRadius: 8, borderColor: '#3f3f46', background: '#09090b' }}
              />
              <Bar dataKey="minutes" fill="#22c55e" name="minutes" radius={[6, 6, 6, 6]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
