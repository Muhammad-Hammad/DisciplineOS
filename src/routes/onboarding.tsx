import type { PomodoroPresetIdDTO } from '@shared/schemas/settings.schema'
import type { ReactElement } from 'react'

import { useEffect, useMemo, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { pomodoroFieldsForPreset } from '@/lib/pomodoroPresets'

const TOTAL_STEPS = 7

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`
}

export default function OnboardingPage(): ReactElement {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [step, setStep] = useState(0)

  const settings = useQuery({ queryKey: ['settings'], queryFn: () => window.api.settings.get() })

  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [sawNotify, setSawNotify] = useState(false)
  const [autoStart, setAutoStart] = useState(false)
  const [presetSelection, setPresetSelection] = useState<PomodoroPresetIdDTO>('classic')

  const [customWork, setCustomWork] = useState(25)
  const [customShort, setCustomShort] = useState(5)
  const [customLong, setCustomLong] = useState(15)
  const [customUntil, setCustomUntil] = useState(4)

  const [taskTitle, setTaskTitle] = useState('Try DisciplineOS')
  const [startsLocal, setStartsLocal] = useState(() =>
    toDatetimeLocalValue(Date.now() + 5 * 60_000),
  )
  const [taskDurationMin, setTaskDurationMin] = useState(25)

  useEffect(() => {
    if (settings.data === undefined) return
    setTimezone(settings.data.timezone)
    setAutoStart(settings.data.autoStartEnabled)
    setPresetSelection(settings.data.defaultPomodoroPreset)
    if (settings.data.customPomodoro !== null) {
      setCustomWork(settings.data.customPomodoro.workMin)
      setCustomShort(settings.data.customPomodoro.shortBreakMin)
      setCustomLong(settings.data.customPomodoro.longBreakMin)
      setCustomUntil(settings.data.customPomodoro.pomodorosUntilLong)
    }
  }, [settings.data])

  const zoneOptions = useMemo((): string[] => {
    if (typeof Intl.supportedValuesOf === 'function') {
      try {
        return Intl.supportedValuesOf('timeZone')
      } catch {
        return ['UTC']
      }
    }
    return ['UTC', 'Etc/UTC', 'America/New_York', 'Europe/London', 'Asia/Dubai']
  }, [])

  const patchSettings = useMutation({
    mutationFn: (patch: Parameters<typeof window.api.settings.update>[0]) => window.api.settings.update(patch),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  const finishOnboarding = useMutation({
    mutationFn: (): Promise<void> => window.api.onboarding.finish(),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  async function persistPresetBeforeLeave(): Promise<void> {
    if (presetSelection === 'custom') {
      await patchSettings.mutateAsync({
        defaultPomodoroPreset: 'custom',
        customPomodoro: {
          workMin: customWork,
          shortBreakMin: customShort,
          longBreakMin: customLong,
          pomodorosUntilLong: customUntil,
        },
      })
      return
    }
    await patchSettings.mutateAsync({ defaultPomodoroPreset: presetSelection })
  }

  async function advance(): Promise<void> {
    if (step === 1) {
      await patchSettings.mutateAsync({ timezone })
      setStep(2)
      return
    }

    if (step === 2) {
      if (!sawNotify) {
        toast.error('Confirm you saw the test notification.')
        return
      }
      setStep(3)
      return
    }

    if (step === 5) {
      await persistPresetBeforeLeave()
      setStep(6)
      return
    }

    if (step < TOTAL_STEPS - 1) {
      setStep((value) => value + 1)
    }
  }

  function regress(): void {
    if (step === 0) return
    setStep((value) => value - 1)
  }

  async function submitStarterTask(): Promise<void> {
    const millis = Math.trunc(new Date(startsLocal).getTime())
    if (Number.isNaN(millis)) {
      toast.error('Start time invalid')
      return
    }

    const base = pomodoroFieldsForPreset('classic')

    try {
      await window.api.task.create({
        title: taskTitle.trim().length > 0 ? taskTitle.trim() : 'Try DisciplineOS',
        startsAt: millis,
        durationMin: taskDurationMin,
        workMin: base.workMin,
        shortBreakMin: base.shortBreakMin,
        longBreakMin: base.longBreakMin,
        pomodorosUntilLong: base.pomodorosUntilLong,
        repeatRule: null,
        priority: 3,
      })
      await finishOnboarding.mutateAsync()
      void qc.invalidateQueries({ queryKey: ['tasks', 'today'] })
      toast.success('Welcome aboard')
      await navigate({ to: '/' })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not finish onboarding')
    }
  }

  const nextLabel = step === 3 ? 'Got it' : 'Next'

  return (
    <div className="min-h-screen bg-zinc-950 px-6 py-10 text-zinc-50">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <header className="flex items-center justify-between gap-4">
          <p className="text-xs uppercase tracking-[0.3em] text-zinc-500">
            onboarding step {String(step + 1)} / {String(TOTAL_STEPS)}
          </p>
          <div className="flex gap-1">
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
              <span
                key={String(idx)}
                className={
                  idx <= step ? 'h-1.5 w-8 rounded-full bg-indigo-500' : 'h-1.5 w-8 rounded-full bg-zinc-800'
                }
                aria-hidden
              />
            ))}
          </div>
        </header>

        <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-6">
          {step === 0 ? (
            <div className="space-y-3">
              <h1 className="text-2xl font-semibold tracking-tight text-white">Welcome</h1>
              <p className="text-lg text-zinc-200">
                DisciplineOS doesn't motivate you. It measures whether you showed up.
              </p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Timezone</h2>
              <p className="text-sm text-zinc-400">
                Detected timezone:{' '}
                <span className="font-mono text-indigo-200">
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}
                </span>
              </p>
              <div className="space-y-2">
                <Label htmlFor="onboarding-tz">Override IANA timezone</Label>
                <select
                  id="onboarding-tz"
                  className="focus-ring h-11 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {zoneOptions.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Notifications</h2>
              <p className="text-sm text-zinc-400">
                Desktop notifications carry restart prompts and weekly recaps. Send a test ping from the main process.
              </p>
              <Button
                type="button"
                variant="secondary"
                className="min-h-11"
                onClick={() => {
                  void (async (): Promise<void> => {
                    const result = await window.api.system.sendTestNotification()
                    if (result.ok) {
                      toast.success('Notification dispatched')
                    } else {
                      toast.error(result.error ?? 'Notification failed')
                    }
                  })()
                }}
              >
                Send test notification
              </Button>
              <div className="flex items-start gap-3 rounded-lg border border-zinc-800 p-3">
                <input
                  id="saw-notify"
                  type="checkbox"
                  checked={sawNotify}
                  onChange={(evt) => setSawNotify(evt.target.checked)}
                  className="focus-ring mt-1 h-4 w-4 shrink-0 rounded border border-zinc-600 bg-zinc-950 accent-indigo-500"
                />
                <div>
                  <Label htmlFor="saw-notify" className="text-sm text-zinc-100">
                    I saw it
                  </Label>
                  <p className="text-xs text-zinc-500">Required before continuing.</p>
                </div>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-3">
              <h2 className="text-xl font-semibold text-white">Idle detection</h2>
              <p className="text-sm leading-relaxed text-zinc-300">
                The main process samples idle hints so the scheduler knows whether you stepped away versus staying at
                the desk quietly. Missed commitments become analytics rows tagged absent, ignored, or awaiting a response
                instead of silently marking success.
              </p>
              <p className="text-sm text-zinc-500">
                KVM viewers, VMs, or hardened privacy stacks can distort these cues; treat classifications as telemetry,
                not verdicts.
              </p>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Auto-start</h2>
              <p className="text-sm text-zinc-400">
                Register with the OS login items so DisciplineOS opens ahead of procrastination packaged builds only.
              </p>
              <div className="flex items-center gap-3">
                <input
                  id="auto-boot"
                  type="checkbox"
                  checked={autoStart}
                  onChange={(evt) => {
                    const enabled = evt.target.checked
                    setAutoStart(enabled)
                    void (async (): Promise<void> => {
                      await window.api.system.setAutoStart({ enabled })
                      void qc.invalidateQueries({ queryKey: ['settings'] })
                    })()
                  }}
                  className="focus-ring h-4 w-4 shrink-0 rounded border border-zinc-600 bg-zinc-950 accent-indigo-500"
                />
                <Label htmlFor="auto-boot" className="text-sm text-zinc-100">
                  Launch DisciplineOS at login
                </Label>
              </div>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Default Pomodoro preset</h2>
              <p className="text-sm text-zinc-400">
                The next screen seeds your first shell with Classic internals even when you prefer another pacing for
                later tasks.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <PresetPick
                  label="Classic · 25/5 × 4"
                  active={presetSelection === 'classic'}
                  onPick={() => setPresetSelection('classic')}
                />
                <PresetPick
                  label="Deep · 50/10 × 3"
                  active={presetSelection === 'deep_work'}
                  onPick={() => setPresetSelection('deep_work')}
                />
                <PresetPick
                  label="Sprint · 15/3 × 6"
                  active={presetSelection === 'sprint'}
                  onPick={() => setPresetSelection('sprint')}
                />
                <PresetPick label="Custom" active={presetSelection === 'custom'} onPick={() => setPresetSelection('custom')} />
              </div>
              {presetSelection === 'custom' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <PresetNumber id="custom-work" label="Work minutes" value={customWork} onChange={setCustomWork} />
                  <PresetNumber id="custom-short" label="Short break" value={customShort} onChange={setCustomShort} />
                  <PresetNumber id="custom-long" label="Long break" value={customLong} onChange={setCustomLong} />
                  <PresetNumber
                    id="custom-until"
                    label="Cycles before long"
                    value={customUntil}
                    min={2}
                    onChange={setCustomUntil}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 6 ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Create your first task</h2>
              <p className="text-sm text-zinc-400">
                Defaults to five minutes from now with Classic timer slices for the onboarding task.
              </p>
              <Field id="first-title" label="Title" value={taskTitle} onChange={setTaskTitle} />
              <div className="space-y-2">
                <Label htmlFor="first-start">Starts</Label>
                <Input
                  id="first-start"
                  type="datetime-local"
                  value={startsLocal}
                  className="focus-ring"
                  onChange={(evt) => setStartsLocal(evt.target.value)}
                />
              </div>
              <PresetNumber
                id="first-duration"
                label="Duration minutes"
                value={taskDurationMin}
                min={1}
                onChange={setTaskDurationMin}
              />
            </div>
          ) : null}
        </section>

        <footer className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="min-h-11" disabled={step === 0} onClick={regress}>
            Back
          </Button>
          {step < TOTAL_STEPS - 1 ? (
            <Button
              type="button"
              className="min-h-11"
              disabled={patchSettings.isPending}
              onClick={() => {
                void advance()
              }}
            >
              {nextLabel}
            </Button>
          ) : (
            <Button
              type="button"
              className="min-h-11"
              disabled={finishOnboarding.isPending}
              onClick={() => {
                void submitStarterTask()
              }}
            >
              Finish
            </Button>
          )}
        </footer>
      </div>
    </div>
  )
}

type PresetPickProps = { label: string; active: boolean; onPick: () => void }

function PresetPick(props: PresetPickProps): ReactElement {
  const surface =
    props.active
      ? 'rounded-lg border border-indigo-500 bg-indigo-950/40 p-3 text-left focus-ring min-h-11'
      : 'rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-left text-zinc-200 hover:border-zinc-600 focus-ring min-h-11'

  return (
    <button type="button" onClick={props.onPick} className={surface}>
      <span className="block text-xs font-semibold uppercase tracking-wide text-zinc-400">preset</span>
      <span className="block text-sm text-white">{props.label}</span>
    </button>
  )
}

type PresetNumberProps = {
  id: string
  label: string
  value: number
  min?: number
  onChange: (value: number) => void
}

function PresetNumber(props: PresetNumberProps): ReactElement {
  const min = props.min ?? 1
  return (
    <div className="space-y-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        type="number"
        min={min}
        className="focus-ring"
        value={props.value}
        onChange={(evt) => props.onChange(Number(evt.target.value))}
      />
    </div>
  )
}

type FieldProps = { id: string; label: string; value: string; onChange: (value: string) => void }

function Field(props: FieldProps): ReactElement {
  return (
    <div className="space-y-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        value={props.value}
        className="focus-ring"
        onChange={(evt) => props.onChange(evt.target.value)}
      />
    </div>
  )
}

