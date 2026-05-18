import type { ReactElement } from 'react'

import type { RecapSparklinePointDTO } from '@shared/schemas/recap.schema'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export type RecapSparklineProps = {
  readonly points: RecapSparklinePointDTO[]
}

export default function RecapSparkline(props: RecapSparklineProps): ReactElement {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={props.points} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="dayKey" tick={{ fill: '#a1a1aa', fontSize: 10 }} />
          <YAxis domain={[0, 100]} tick={{ fill: '#a1a1aa', fontSize: 10 }} width={32} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#09090b',
              border: '1px solid #27272a',
              color: '#f4f4f5',
            }}
          />
          <Line
            dataKey="completionRatePct"
            dot={false}
            stroke="#818cf8"
            strokeWidth={2}
            type="monotone"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
