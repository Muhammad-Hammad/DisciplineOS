import type { SyncConflictListItemDTO } from '@shared/schemas/sync.schema'

import { useEffect, useMemo, useState } from 'react'

import type { ReactElement } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function formatCell(value: unknown): string {
  try {
    if (typeof value === 'string') return value
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export type SyncMergeDialogProps = {
  open: boolean
  conflict: SyncConflictListItemDTO | null
  onOpenChange: (open: boolean) => void
  onApplyMerged: (merged: Record<string, unknown>) => Promise<void>
  busy: boolean
}

export function SyncMergeDialog(props: SyncMergeDialogProps): ReactElement {
  const { open, conflict, onOpenChange, onApplyMerged, busy } = props
  const [picks, setPicks] = useState<Record<string, 'local' | 'remote'>>({})
  const [error, setError] = useState<string | null>(null)

  const keys = useMemo(() => {
    if (conflict === null) return [] as string[]
    const ks = new Set<string>([
      ...Object.keys(conflict.localRow),
      ...Object.keys(conflict.remoteRow),
    ])
    return [...ks].sort((a, b) => a.localeCompare(b))
  }, [conflict])

  useEffect(() => {
    if (conflict === null || !open) return
    const seeded: Record<string, 'local' | 'remote'> = {}
    for (const key of keys) {
      seeded[key] = 'local'
    }
    setPicks(seeded)
    setError(null)
  }, [conflict, open, keys])

  async function confirm(): Promise<void> {
    if (conflict === null) return
    setError(null)
    try {
      const merged: Record<string, unknown> = {}
      for (const key of keys) {
        const side = picks[key] ?? 'local'
        merged[key] = side === 'remote' ? conflict.remoteRow[key] : conflict.localRow[key]
      }
      await onApplyMerged(merged)
      onOpenChange(false)
    } catch {
      setError('Could not persist merged resolution.')
    }
  }

  return (
    <Dialog open={open && conflict !== null} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="sync-merge-desc" className="max-w-3xl">
        {conflict !== null ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-left">Field merge</DialogTitle>
              <DialogDescription className="text-left" id="sync-merge-desc">
                Pick local or remote snapshots per column. Saving writes{' '}
                <code className="text-[11px] text-indigo-200">dirty=1</code> so your merged row participates
                in the next outbound sync.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[55vh] overflow-auto rounded-lg border border-zinc-800">
              <table className="w-full text-left text-xs text-zinc-200">
                <thead className="sticky top-0 bg-zinc-950">
                  <tr className="border-b border-zinc-800">
                    <th className="p-2 font-semibold text-zinc-400">Field</th>
                    <th className="p-2 font-semibold text-indigo-200">Local</th>
                    <th className="p-2 font-semibold text-rose-200">Remote</th>
                    <th className="w-36 p-2 font-semibold text-zinc-300">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((key) => {
                    const side = picks[key] ?? 'local'
                    return (
                      <tr key={key} className="border-b border-zinc-900 align-top">
                        <td className="p-2 font-mono text-[11px] text-zinc-400">{key}</td>
                        <td className="p-2">
                          <pre className="whitespace-pre-wrap break-all text-[11px]">
                            {formatCell(conflict.localRow[key])}
                          </pre>
                        </td>
                        <td className="p-2">
                          <pre className="whitespace-pre-wrap break-all text-[11px]">
                            {formatCell(conflict.remoteRow[key])}
                          </pre>
                        </td>
                        <td className="p-2">
                          <div className="flex flex-col gap-2">
                            <label className="flex items-center gap-2">
                              <input
                                checked={side === 'local'}
                                name={`fld-${conflict.id}-${key}`}
                                type="radio"
                                value="local"
                                onChange={(): void => {
                                  setPicks((prior) => ({ ...prior, [key]: 'local' }))
                                }}
                              />
                              Local
                            </label>
                            <label className="flex items-center gap-2">
                              <input
                                checked={side === 'remote'}
                                name={`fld-${conflict.id}-${key}`}
                                type="radio"
                                value="remote"
                                onChange={(): void => {
                                  setPicks((prior) => ({ ...prior, [key]: 'remote' }))
                                }}
                              />
                              Remote
                            </label>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {error !== null ? <p className="text-xs text-rose-300">{error}</p> : null}
            <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button className="min-h-11" type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                className="min-h-11"
                disabled={busy || keys.length === 0}
                type="button"
                onClick={() => void confirm()}
              >
                Save merged row
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
