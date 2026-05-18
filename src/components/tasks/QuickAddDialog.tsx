import { useState, type ReactElement } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import Plus from 'lucide-react/dist/esm/icons/plus.js'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import type { CreateTaskInputDTO } from '@shared/schemas/task.schema'
import { createTaskInputSchema } from '@shared/schemas/task.schema'

export type QuickAddDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const quickFormSchema = createTaskInputSchema
  .omit({ startsAt: true })
  .extend({
    startsAtLocal: z.string().min(1, 'Pick a start time'),
  })

type QuickFormValues = z.infer<typeof quickFormSchema>

type PomodoroPresetKey = 'classic' | 'deep' | 'sprint' | 'custom'

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function QuickAddDialog({ open, onOpenChange }: QuickAddDialogProps): ReactElement {
  const qc = useQueryClient()
  const [presetKey, setPresetKey] = useState<PomodoroPresetKey>('classic')

  const form = useForm<QuickFormValues>({
    resolver: zodResolver(quickFormSchema),
    defaultValues: {
      title: '',
      startsAtLocal: toDatetimeLocalValue(Date.now() + 8 * 60 * 1000),
      durationMin: 120,
      workMin: 25,
      shortBreakMin: 5,
      pomodorosUntilLong: 4,
      repeatRule: null,
      priority: 3,
      category: undefined,
    },
  })

  const { register, handleSubmit, setValue } = form

  const mutate = useMutation({
    mutationFn: (body: CreateTaskInputDTO) => window.api.task.create(body),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['tasks', 'today'] })
      toast.success('Task created')
      onOpenChange(false)
    },
    onError: (reason: unknown): void => {
      toast.error(reason instanceof Error ? reason.message : 'Could not create task')
    },
  })

  function onSubmit(raw: QuickFormValues): void {
    const millis = Math.trunc(new Date(raw.startsAtLocal).getTime())
    if (Number.isNaN(millis)) {
      toast.error('Invalid start time')
      return
    }
    const dto = createTaskInputSchema.safeParse({
      title: raw.title.trim(),
      startsAt: millis,
      durationMin: raw.durationMin,
      workMin: raw.workMin,
      shortBreakMin: raw.shortBreakMin,
      pomodorosUntilLong: raw.pomodorosUntilLong,
      repeatRule: raw.repeatRule ?? null,
      priority: raw.priority ?? 3,
      category: raw.category,
    })
    if (!dto.success) {
      toast.error(dto.error.issues.map((i) => i.message).join('; '))
      return
    }
    mutate.mutate(dto.data)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] overflow-y-auto border-zinc-800 bg-zinc-950">
        <DialogHeader>
          <DialogTitle>Quick add task</DialogTitle>
          <DialogDescription>
            Validated with the same Zod schema the main process runs on <code className="text-xs text-indigo-300">task.create</code>.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            void handleSubmit(onSubmit)(event)
          }}
        >
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Pomodoro preset</p>
            <div className="grid grid-cols-2 gap-2">
              <PresetCard
                label="Classic"
                description="120m · 25 / 5"
                state={presetKey === 'classic' ? 'selected' : 'default'}
                onPick={() => {
                  setPresetKey('classic')
                  setValue('durationMin', 120)
                  setValue('workMin', 25)
                  setValue('shortBreakMin', 5)
                  setValue('pomodorosUntilLong', 4)
                }}
              />
              <PresetCard
                label="Deep work"
                description="200m · 50 / 10"
                state={presetKey === 'deep' ? 'selected' : 'default'}
                onPick={() => {
                  setPresetKey('deep')
                  setValue('durationMin', 200)
                  setValue('workMin', 50)
                  setValue('shortBreakMin', 10)
                  setValue('pomodorosUntilLong', 4)
                }}
              />
              <PresetCard
                label="Sprint"
                description="90m · 15 / 3"
                state={presetKey === 'sprint' ? 'selected' : 'default'}
                onPick={() => {
                  setPresetKey('sprint')
                  setValue('durationMin', 90)
                  setValue('workMin', 15)
                  setValue('shortBreakMin', 3)
                  setValue('pomodorosUntilLong', 5)
                }}
              />
              <PresetCard
                label="Custom"
                description="Edit fields manually"
                state={presetKey === 'custom' ? 'selected' : 'default'}
                onPick={() => setPresetKey('custom')}
              />
            </div>
          </section>

          <div className="space-y-1">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" autoComplete="off" {...register('title')} aria-invalid={form.formState.errors.title !== undefined ? true : false} />
            {form.formState.errors.title?.message !== undefined ? (
              <p className="text-xs text-rose-400">{form.formState.errors.title.message}</p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="task-start">Starts</Label>
            <Input id="task-start" type="datetime-local" {...register('startsAtLocal')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="dur">Duration min</Label>
              <Input
                id="dur"
                type="number"
                min={1}
                {...register('durationMin', { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prio">Priority (1–5)</Label>
              <Input id="prio" type="number" min={1} max={5} {...register('priority', { valueAsNumber: true })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="work">Focus min</Label>
              <Input id="work" type="number" min={1} {...register('workMin', { valueAsNumber: true })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="short">Short break min</Label>
              <Input
                id="short"
                type="number"
                min={0}
                {...register('shortBreakMin', { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="long-run">Cycles before long break</Label>
              <Input id="long-run" type="number" min={2} {...register('pomodorosUntilLong', { valueAsNumber: true })} />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="cat">Category (optional)</Label>
            <Input id="cat" {...register('category')} />
          </div>

          <DialogFooter className="gap-2 pt-4 sm:gap-0">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="min-h-11" disabled={mutate.isPending}>
              {mutate.isPending ? 'Saving…' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function QuickAddFab(props: { onClick: () => void }): ReactElement {
  return (
    <Button
      type="button"
      size="icon"
      variant="secondary"
      aria-label="Open quick add task"
      className="fixed bottom-8 right-8 z-40 h-14 w-14 rounded-full border border-zinc-800 bg-zinc-900 shadow-xl"
      onClick={props.onClick}
    >
      <Plus className="h-6 w-6" aria-hidden />
    </Button>
  )
}

type PresetCardProps = {
  label: string
  description: string
  state: 'selected' | 'default'
  onPick: () => void
}

function PresetCard(props: PresetCardProps): ReactElement {
  const surface =
    props.state === 'selected'
      ? 'rounded-lg border border-indigo-500 bg-indigo-950/40 p-3 text-left text-sm text-zinc-50 focus-visible:outline focus-visible:ring-2 focus-visible:ring-indigo-400 min-h-11'
      : 'rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-left text-sm text-zinc-200 hover:border-zinc-600 focus-visible:outline focus-visible:ring-2 focus-visible:ring-indigo-400 min-h-11'

  return (
    <button type="button" onClick={props.onPick} className={surface}>
      <div className="font-semibold text-zinc-50">{props.label}</div>
      <div className="text-xs text-zinc-400">{props.description}</div>
    </button>
  )
}
