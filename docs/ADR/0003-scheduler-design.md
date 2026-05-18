# ADR 0003 — Scheduler design

## Status

Accepted

## Context

Timers in the renderer sleep under background throttling. Laptop suspend freezes JavaScript indefinitely. Crash mid-session must not lose the current pomodoro phase beyond what SQLite already recorded.

## Decision

- **Five-second tick:** `Scheduler` runs `setInterval` at 5000 ms Wall time, calls `tick()`, and updates `anchorHrtime` with `process.hrtime.bigint()` for future drift investigations (wall skew correction uses `maybeDriftReconcile`).
- **Drift reconciliation:** If `(now - lastWall - tickMs)` magnitude exceeds ninety seconds while a phase is active and not paused, extend `phaseEndsWallMs` so long idle gaps do not instantly fire completions.
- **Persisted state:** Task rows, `task_sessions` rows, and reflection rows reflect progress; the UI reads snapshots over IPC; crash recovery rehydrates from SQLite + next `tick`.
- **Suspend / resume:** `powerMonitor` listeners call `onSystemSuspend` / `onSystemResume`. Resume passes actual wall time; `classifyTasksAcrossSuspendGap` flags tasks whose windows were entirely contained in the sleep interval.
- **Missed classifier:** SQL-driven updates mark overdue `upcoming` rows as `missed-absent` and apply suspend-gap classification separately from idle correlation (`presenceMaxGapMs` supports future heuristics).
- **Reflection deadline:** The five-minute reflection window uses `globalThis.setTimeout` (not `node:timers` imports) so automated tests can advance the same timers as production.

## Consequences

- Large time jumps must be simulated in tests with stepped `tick()` calls; single 90+ second jumps trigger drift logic intentionally.
- Electron sleep semantics remain best-effort; absolute precision across suspend is impossible, so classification favors conservative status updates.
