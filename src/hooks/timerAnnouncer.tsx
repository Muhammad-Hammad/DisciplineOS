import type { PomodoroTimerStateDTO } from '@shared/api'
import type { ReactElement } from 'react'

import { useEffect, useRef, useState } from 'react'

/** Announce minute bucket changes for NVDA/JAWS without spamming every second on the countdown surface. */
export type TimerAnnouncerProps = {
  variant: PomodoroTimerStateDTO['variant'] | undefined
  phaseRemainingMsApprox: number | null | undefined
  activeTaskTitle: string
}

export function TimerAnnouncer(props: TimerAnnouncerProps): ReactElement {
  const [text, setText] = useState('')
  const lastBucketRef = useRef<number | null>(null)

  useEffect(() => {
    lastBucketRef.current = null

    const tick = (): void => {
      if (
        props.variant !== 'running' ||
        props.phaseRemainingMsApprox === null ||
        props.phaseRemainingMsApprox === undefined
      ) {
        lastBucketRef.current = null
        setText('')
        return
      }

      const bucket = Math.max(1, Math.ceil(props.phaseRemainingMsApprox / 60_000))
      if (lastBucketRef.current === bucket) return
      lastBucketRef.current = bucket
      const title = props.activeTaskTitle.length > 0 ? props.activeTaskTitle : 'focused task'
      setText(`${String(bucket)} minutes remaining in ${title}`)
    }

    tick()
    const id = window.setInterval(tick, 1000)
    return (): void => window.clearInterval(id)
  }, [props.variant, props.phaseRemainingMsApprox, props.activeTaskTitle])

  return (
    <div
      aria-atomic="true"
      aria-live="polite"
      className="pointer-events-none absolute left-[-10000px] h-px w-px overflow-hidden opacity-0"
      role="status"
    >
      {text}
    </div>
  )
}
