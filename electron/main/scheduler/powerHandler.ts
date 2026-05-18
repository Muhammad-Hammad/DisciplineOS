import { powerMonitor } from 'electron'

export type PowerSuspendTarget = {
  onSystemSuspend: () => void
  onSystemResume: (nowMs: number) => void
}

export function attachPowerMonitor(target: PowerSuspendTarget): void {
  powerMonitor.on('suspend', () => {
    target.onSystemSuspend()
  })

  powerMonitor.on('resume', () => {
    target.onSystemResume(Date.now())
  })
}
