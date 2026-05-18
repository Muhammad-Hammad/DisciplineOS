import { clearInterval, setInterval } from 'node:timers'

import type { PomodoroTimerStateDTO } from '../../shared/api'
import type { TaskDTO } from '../../shared/schemas/task.schema'
import type { TaskSessionDTO } from '../../shared/schemas/session.schema'

import type { SQLiteDatabase } from '../db/sqlite'

import {
  classifyTasksAcrossSuspendGap,
  markOverdueUpcomingAbsent,
} from '../idle/missedClassifier'
import { broadcastRenderer } from '../context'

import { log } from '../logger'
import { notifyIfSupported } from '../notifications/notify'

import { findReflectionForSession, insertReflection } from '../db/repositories/reflections'
import { insertSession, updateSession } from '../db/repositories/sessions'
import {
  getTask,
  listUpcomingDue,
  updateTaskStatus,
  updateTaskFields,
} from '../db/repositories/tasks'

import { attachPowerMonitor, type PowerSuspendTarget } from './powerHandler'

import {
  millisecondsFromMinutes,
  buildWorkPlan,
  type PlannedSegment,
} from './pomodoroMachine'

import { materializeRecurring } from './recurring'

export type SchedulerDeps = {
  readonly getDb: () => SQLiteDatabase
}

type Awaiting = {
  workSessionId: string
  taskId: string
  expiresAtMs: number
  timeout: ReturnType<typeof globalThis.setTimeout>
}

export class Scheduler implements PowerSuspendTarget {
  deps: SchedulerDeps

  readonly tickMs = 5000

  private tickHandle: ReturnType<typeof setInterval> | null = null

  private lastWall = Date.now()

  private paused = false

  private recurringMaterializeTick = 0

  private pauseStartedWallMs = 0

  suspendFrozen = false

  suspendStartWall: number | null = null

  anchorHrtime = process.hrtime.bigint()

  phaseEndsWallMs = Number.POSITIVE_INFINITY

  activeTask: TaskDTO | null = null

  segments: PlannedSegment[] = []

  segmentIndex = 0

  activeSession: TaskSessionDTO | null = null

  awaitingReflection: Awaiting | null = null

  constructor(deps: SchedulerDeps) {
    this.deps = deps
    attachPowerMonitor(this)
  }

  start(): void {
    if (this.tickHandle) return
    this.tryMaterializeRecurring()
    this.tickHandle = setInterval(() => {
      try {
        this.tick()
      } catch (err) {
        log.error('scheduler tick', err)
      }
    }, this.tickMs)
  }

  dispose(): void {
    if (this.tickHandle) clearInterval(this.tickHandle)
    this.tickHandle = null
    if (this.awaitingReflection) globalThis.clearTimeout(this.awaitingReflection.timeout)
    this.awaitingReflection = null
  }

  getActiveSessionRow(): TaskSessionDTO | null {
    return this.activeSession
  }

  snapshotTimer(): PomodoroTimerStateDTO {
    const title = () => `DisciplineOS${this.activeTask ? ` — ${this.activeTask.title}` : ''}`
    if (this.awaitingReflection)
      return {
        variant: 'idle',
        meta: { tray: 'running', tooltip: `${title()} — reflection due` },
        nextStartsAtMs: null,
      }
    if (!this.activeTask)
      return {
        variant: 'idle',
        meta: { tray: 'idle', tooltip: title() },
        nextStartsAtMs: nextStartsHint(this),
      }
    if (this.paused)
      return {
        variant: 'paused',
        meta: {
          tray: 'idle',
          tooltip: `${title()} (paused)`,
        },
        taskId: this.activeTask.id,
        phaseEndsAtWallMs: this.phaseEndsWallMs,
        pausedSecondsAccum: this.activeTask.pausedSeconds,
      }
    const remaining =
      Number.isFinite(this.phaseEndsWallMs)
        ? Math.max(0, this.phaseEndsWallMs - Date.now())
        : null
    const tray = 'running' as const
    return {
      variant: 'running',
      meta: {
        tray,
        tooltip: title(),
      },
      taskId: this.activeTask.id,
      phaseEndsAtWallMs: this.phaseEndsWallMs,
      phaseRemainingMsApprox: remaining,
    }

  }

  pauseTimer(): void {
    if (this.paused) return
    if (!this.activeSession || !this.activeTask || !Number.isFinite(this.phaseEndsWallMs))
      return
    this.paused = true
    this.pauseStartedWallMs = Date.now()
  }

  resumeTimer(): void {
    if (!this.paused) return
    const skewMs = Date.now() - this.pauseStartedWallMs
    if (Number.isFinite(this.phaseEndsWallMs)) this.phaseEndsWallMs += skewMs
    this.paused = false
  }

  /** Global shortcut target — toggles whichever pause state matches the scheduler surface. */
  togglePauseResume(): void {
    if (this.awaitingReflection) return
    if (!this.activeTask || !this.activeSession) return
    if (!Number.isFinite(this.phaseEndsWallMs)) return
    if (this.paused) this.resumeTimer()
    else this.pauseTimer()
  }

  skipPhase(): void {
    this.finishCurrentPhase(Date.now(), 'skipped')
  }

  stopSession(): void {
    const db = this.deps.getDb()
    const now = Date.now()
    if (this.activeSession)
      updateSession(db, this.activeSession.id, { endedAt: now, status: 'cancelled' })
    const tid = this.activeTask?.id
    if (tid) updateTaskStatus(db, tid, 'upcoming')
    this.clearTimersOnly()
    this.resetRuntime()
  }

  submitReflection(input: {
    sessionId: string
    taskId: string
    body: string | null
  }): void {
    const db = this.deps.getDb()
    if (this.awaitingReflection?.workSessionId !== input.sessionId) return
    globalThis.clearTimeout(this.awaitingReflection.timeout)
    this.awaitingReflection = null
    const existed = findReflectionForSession(db, input.sessionId)
    if (!existed)
      insertReflection(db, {
        sessionId: input.sessionId,
        taskId: input.taskId,
        body: input.body,
        status: 'submitted',
      })
    else
      db
        .prepare(`UPDATE reflections SET body = ?, status = ?, dirty = 1, updated_at = ? WHERE id = ?`)
        .run(input.body, 'submitted', Date.now(), existed.id)
    updateTaskStatus(db, input.taskId, 'completed')
    broadcastRenderer('statusChanged', {
      sessionId: input.sessionId,
      taskId: input.taskId,
      status: 'completed',
    })
    this.resetRuntime()
  }

  openReflectionPulse(sessionId: string, taskId: string): void {
    const slot = this.awaitingReflection
    if (slot?.workSessionId !== sessionId) return
    broadcastRenderer('reflectionRequired', {
      sessionId,
      taskId,
      expiresAtMs: slot.expiresAtMs,
    })
  }

  onSystemSuspend(): void {
    this.suspendFrozen = true
    this.suspendStartWall = Date.now()
  }

  onSystemResume(nowMs: number): void {
    const from = this.suspendStartWall
    this.suspendFrozen = false
    this.lastWall = nowMs
    if (from !== null) classifyTasksAcrossSuspendGap(this.deps.getDb(), from, nowMs)
    this.suspendStartWall = null
    this.maybeDriftReconcile(nowMs)
  }

  private maybeDriftReconcile(nowMs: number): void {
    const drift = Math.abs(nowMs - (this.lastWall + this.tickMs))
    if (
      drift > 90_000 &&
      Number.isFinite(this.phaseEndsWallMs) &&
      !this.paused
    )
      this.phaseEndsWallMs += nowMs - this.lastWall - this.tickMs
  }

  tick(): void {
    if (this.suspendFrozen) return
    const now = Date.now()
    markOverdueUpcomingAbsent(this.deps.getDb(), now)
    this.maybeDriftReconcile(now)
    if (!this.paused) this.rollPhase(now)
    this.tryPickupDue(now)
    this.recurringMaterializeTick += 1
    if (this.recurringMaterializeTick % 60 === 0) this.tryMaterializeRecurring()
    const remainingApprox =
      this.activeSession && !this.paused && Number.isFinite(this.phaseEndsWallMs)
        ? Math.max(0, this.phaseEndsWallMs - now)
        : null
    broadcastRenderer('timerTick', {
      serverNow: now,
      remainingMsApprox: remainingApprox,
    })
    this.anchorHrtime = process.hrtime.bigint()
    this.lastWall = now
  }

  private rollPhase(now: number): void {
    if (!this.activeSession) return
    if (!Number.isFinite(this.phaseEndsWallMs)) return
    if (now < this.phaseEndsWallMs) return
    this.finishCurrentPhase(now, 'completed')
  }

  /**
   * Work segment completion opens the mandatory reflection handshake.
   */
  private finishCurrentPhase(nowMs: number, terminal: 'completed' | 'skipped'): void {
    const db = this.deps.getDb()
    const sessionRow = this.activeSession
    const taskRow = this.activeTask
    const segmentRow =
      this.segmentIndex < this.segments.length ? this.segments[this.segmentIndex] : undefined
    if (!sessionRow || !taskRow || segmentRow === undefined) return
    updateSession(db, sessionRow.id, {
      endedAt: nowMs,
      status: terminal,
    })

    const isFinalWorkPiece =
      segmentRow.phase === 'work' && this.segmentIndex >= this.segments.length - 1
    if (isFinalWorkPiece) {
      const wsId = sessionRow.id
      updateTaskFields(db, taskRow.id, { dirty: true })
      notifyIfSupported(
        {
          title: `${taskRow.title} complete`,
          body: `Tap within 5 minutes to capture reflection.`,
        },
        () => {
          this.openReflectionPulse(wsId, taskRow.id)
        },
      )
      this.scheduleAwaiting(wsId, taskRow.id)
      this.activeSession = null
      this.phaseEndsWallMs = Number.POSITIVE_INFINITY
      return
    }
    this.segmentIndex += 1
    this.spawnSegment(nowMs)
  }

  private scheduleAwaiting(workSessionId: string, taskId: string): void {
    const db = this.deps.getDb()
    const expiresAtMs = Date.now() + 300_000
    if (this.awaitingReflection) globalThis.clearTimeout(this.awaitingReflection.timeout)
    const tid = globalThis.setTimeout(() => this.expireReflection(db, workSessionId, taskId), 300_000)
    this.awaitingReflection = { workSessionId, taskId, expiresAtMs, timeout: tid }
    broadcastRenderer('reflectionRequired', {
      sessionId: workSessionId,
      taskId,
      expiresAtMs,
    })
  }

  private expireReflection(db: SQLiteDatabase, wsId: string, taskId: string): void {
    const existed = findReflectionForSession(db, wsId)
    if (!existed)
      insertReflection(db, {
        sessionId: wsId,
        taskId,
        body: null,
        status: 'no-response',
      })
    updateTaskStatus(db, taskId, 'no-response')
    broadcastRenderer('banner', {
      kind: 'reflection-expired',
      sessionId: wsId,
      taskId,
    })
    broadcastRenderer('statusChanged', {
      sessionId: wsId,
      taskId,
      status: 'no-response',
    })
    if (this.awaitingReflection?.workSessionId === wsId)
      this.awaitingReflection = null
    this.resetRuntime()
  }

  private spawnSegment(nowMs: number): void {
    const db = this.deps.getDb()
    const active = this.activeTask
    const segmentRow =
      this.segmentIndex < this.segments.length ? this.segments[this.segmentIndex] : undefined
    if (!active || segmentRow === undefined) return
    const durMs = millisecondsFromMinutes(segmentRow.durationMinutes)
    const kind = segmentRow.phase === 'work' ? 'work' : 'shortBreak'
    const row = insertSession(db, {
      taskId: active.id,
      kind,
      startedAt: nowMs,
      endedAt: null,
      status: 'in_progress',
      notificationSentAt: segmentRow.phase === 'work' ? Date.now() : null,
    })
    this.activeSession = row
    this.phaseEndsWallMs = nowMs + durMs
    this.paused = false
    if (segmentRow.phase === 'work')
      notifyIfSupported(
        {
          title: 'Focused work starts',
          body: active.title,
        },
        () => {
          broadcastRenderer('navigate', { path: '/dashboard' })
        },
      )
  }

  beginTaskFromDue(task: TaskDTO, nowMs: number): void {
    updateTaskStatus(this.deps.getDb(), task.id, 'in_progress')
    this.activeTask = getTask(this.deps.getDb(), task.id)
    if (!this.activeTask) return
    this.segments = buildWorkPlan(
      this.activeTask.durationMin,
      this.activeTask.workMin,
      this.activeTask.shortBreakMin,
    )
    this.segmentIndex = 0
    this.spawnSegment(nowMs)
  }

  /**
   * Picks earliest upcoming task whose wall start is elapsed.
   */
  private tryPickupDue(nowMs: number): void {
    if (this.awaitingReflection) return
    if (this.activeSession) return
    if (suspendFrozenBlocks(this)) return
    const dueList = listUpcomingDue(this.deps.getDb(), nowMs)
    const dueCandidate = dueList.find((task) => task.startsAt <= nowMs)
    if (dueCandidate === undefined) return
    this.beginTaskFromDue(dueCandidate, nowMs)
  }

  private tryMaterializeRecurring(): void {
    try {
      materializeRecurring({
        db: this.deps.getDb(),
        horizonMs: 30 * 24 * 60 * 60 * 1000,
      })
    } catch (err: unknown) {
      log.error('recurring materialize', err)
    }
  }

  private clearTimersOnly(): void {
    if (this.awaitingReflection) globalThis.clearTimeout(this.awaitingReflection.timeout)
    this.awaitingReflection = null
  }

  private resetRuntime(): void {
    this.activeTask = null
    this.activeSession = null
    this.segmentIndex = 0
    this.segments = []
    this.phaseEndsWallMs = Number.POSITIVE_INFINITY
    this.paused = false
  }
}

function suspendFrozenBlocks(s: Scheduler): boolean {
  return s.suspendFrozen
}

function nextStartsHint(s: Scheduler): number | null {
  const db = s.deps.getDb()
  const rows = listUpcomingDue(db, Number.MAX_SAFE_INTEGER)
  const sorted = [...rows].sort((a, b) => a.startsAt - b.startsAt)
  return sorted.at(0)?.startsAt ?? null
}
