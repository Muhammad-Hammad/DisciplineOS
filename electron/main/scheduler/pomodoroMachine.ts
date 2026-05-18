export type PlannedSegment = {
  phase: 'work' | 'shortBreak'
  durationMinutes: number
}

export function buildWorkPlan(
  durationMinTotal: number,
  workChunkMin: number,
  shortBreakMin: number,
): PlannedSegment[] {
  const plan: PlannedSegment[] = []
  let remaining = durationMinTotal
  while (remaining > 0) {
    const slice = Math.min(workChunkMin, remaining)
    plan.push({ phase: 'work', durationMinutes: slice })
    remaining -= slice
    if (remaining > 0) {
      plan.push({ phase: 'shortBreak', durationMinutes: shortBreakMin })
    }
  }
  return plan
}

export function millisecondsFromMinutes(min: number): number {
  return min * 60_000
}
