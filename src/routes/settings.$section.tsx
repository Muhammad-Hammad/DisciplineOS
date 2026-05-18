import type { SyncConflictListItemDTO, SyncConfigureDTO, SyncResolvePayloadDTO } from '@shared/schemas/sync.schema'
import type { SettingsPatchDTO } from '@shared/schemas/settings.schema'

import type { FormEvent, ReactElement } from 'react'

import { useEffect, useState } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'

import { SyncMergeDialog } from '@/components/sync/SyncMergeDialog'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

function readSettingSection(candidate: unknown): string {
  if (candidate === undefined || typeof candidate !== 'object' || candidate === null) {
    return 'general'
  }
  const slug: unknown = Reflect.get(candidate, 'section')

  return typeof slug === 'string' && slug.trim().length > 0 ? slug : 'general'
}

export default function SettingsSectionPage(): ReactElement {
  const qc = useQueryClient()
  const section = readSettingSection(useParams({ strict: false }))

  const settings = useQuery({ queryKey: ['settings'], queryFn: () => window.api.settings.get() })

  const syncStatus = useQuery({ queryKey: ['sync-status'], queryFn: () => window.api.sync.status() })

  const conflictsQuery = useQuery({
    enabled: section === 'data',
    queryKey: ['sync', 'conflicts'],
    queryFn: (): Promise<readonly SyncConflictListItemDTO[]> => window.api.sync.listConflicts(),
    refetchInterval: section === 'data' ? 30_000 : false,
  })

  const [endpoint, setEndpoint] = useState('')
  const [token, setToken] = useState('')
  const [toggleAccel, setToggleAccel] = useState('')
  const [quickAccel, setQuickAccel] = useState('')

  const [supabaseUrl, setSupabaseUrl] = useState('')
  const [supabaseAnon, setSupabaseAnon] = useState('')
  const [syncEnabledDraft, setSyncEnabledDraft] = useState(false)
  const [providerDraft, setProviderDraft] = useState<'none' | 'supabase' | 'rest'>('none')
  const [mergeConflict, setMergeConflict] = useState<SyncConflictListItemDTO | null>(null)
  const [mergeOpen, setMergeOpen] = useState(false)

  useEffect(() => {
    if (settings.data === undefined) return
    const g = settings.data

    setEndpoint(g.syncEndpoint ?? '')
    setToggleAccel(g.globalHotkeys.toggleTimer ?? '')
    setQuickAccel(g.globalHotkeys.quickAddTask ?? '')
    setToken('')
    setSupabaseUrl(g.syncSupabaseUrl ?? '')
    setSupabaseAnon('')
    setSyncEnabledDraft(g.syncEnabled)
    setProviderDraft(g.syncProvider)
  }, [settings.data])

  const patchSettings = useMutation({
    mutationFn: (body: SettingsPatchDTO) => window.api.settings.update(body),
    onSuccess: (): void => {
      void qc.invalidateQueries({ queryKey: ['settings'] })
      toast.success('Applied locally.')
    },
  })

  const configureSync = useMutation({
    mutationFn: (body: SyncConfigureDTO) => window.api.sync.configure(body),
    onSuccess: (): void => {
      toast.success('Sync preferences saved.')
      void qc.invalidateQueries({ queryKey: ['settings'] })
      void qc.invalidateQueries({ queryKey: ['sync-status'] })
    },
  })

  const runSyncNow = useMutation({
    mutationFn: () => window.api.sync.runNow(),
    onSuccess: (res): void => {
      toast.success(
        `Synced: ${res.pushed.toString()} rows pushed, ${res.pulled.toString()} inbound merges, ${res.conflicts.toString()} new conflicts queued.`,
      )
      void qc.invalidateQueries({ queryKey: ['sync', 'conflicts'] })
      void qc.invalidateQueries({ queryKey: ['sync-status'] })
    },
    onError: (err: unknown): void => {
      toast.error(err instanceof Error ? err.message : 'Sync failed.')
    },
  })

  const resolveRow = useMutation({
    mutationFn: (payload: SyncResolvePayloadDTO) => window.api.sync.resolveConflict(payload),
    onSuccess: (): void => {
      toast.success('Conflict resolved.')
      void qc.invalidateQueries({ queryKey: ['sync', 'conflicts'] })
    },
    onError: (err: unknown): void => {
      toast.error(err instanceof Error ? err.message : 'Resolve failed.')
    },
  })

  async function probe(label: string, accel: string): Promise<void> {
    const ready = accel.trim()
    if (ready.length === 0) {
      toast.warning('Type an Electron accelerator')
      return
    }
    const signal = await window.api.hotkeys.register(ready)
    if (signal.ok) {
      toast.success(`${label} binding looks free`)
    } else {
      toast.error(signal.error ?? 'Probe failed')
    }
  }

  async function manualUpdaterPing(): Promise<void> {
    await window.api.updater.checkForUpdatesManual()
    toast.info('electron-updater ping dispatched')
  }

  function persistShortcuts(): void {
    patchSettings.mutate({
      globalHotkeys: {
        toggleTimer: toggleAccel.trim().length > 0 ? toggleAccel.trim() : null,
        quickAddTask: quickAccel.trim().length > 0 ? quickAccel.trim() : null,
      },
    })
  }

  function onSyncForm(submitEvt: FormEvent<HTMLFormElement>): void {
    submitEvt.preventDefault()
    const body: SyncConfigureDTO = {
      syncEnabled: syncEnabledDraft,
      provider: providerDraft,
      restEndpoint: endpoint.trim().length > 0 ? endpoint.trim() : null,
      restToken: token.trim().length > 0 ? token.trim() : null,
      supabaseUrl: supabaseUrl.trim().length > 0 ? supabaseUrl.trim() : null,
      supabaseAnonKey: supabaseAnon.trim().length > 0 ? supabaseAnon.trim() : null,
    }
    configureSync.mutate(body)
  }

  const general = settings.data
  const rows = [...(conflictsQuery.data ?? [])]

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10 px-6 py-12 text-white">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <p className="text-xs uppercase tracking-[0.4em] text-indigo-200">preferences</p>
          <h1 className="text-3xl font-semibold">Settings workspace</h1>
          <p className="text-sm text-zinc-400">
            Segments route through TanStack <code className="text-zinc-500">$section</code>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/">Home</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link params={{ section: 'general' }} to="/settings/$section">
              General
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link params={{ section: 'shortcuts' }} to="/settings/$section">
              Automation
            </Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link params={{ section: 'data' }} to="/settings/$section">
              Data plane
            </Link>
          </Button>
        </div>
      </header>

      {section === 'general' ? (
        <section className="rounded-2xl border border-zinc-800 bg-black/65 p-5">
          <h2 className="mb-4 text-xl font-semibold text-indigo-100">Comfort & presence</h2>
          {general === undefined ? (
            <p className="text-sm text-zinc-500">Hydrating KV…</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-3">
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={() => patchSettings.mutate({ minimizeToTray: !general.minimizeToTray })}
                >
                  Tray {general.minimizeToTray ? 'enabled' : 'disabled'}
                </Button>
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={() => patchSettings.mutate({ autoStartEnabled: !general.autoStartEnabled })}
                >
                  Auto launch {general.autoStartEnabled ? 'on' : 'off'}
                </Button>
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={() => patchSettings.mutate({ updater: { autoCheck: !general.updater.autoCheck } })}
                >
                  Auto updater {general.updater.autoCheck ? 'on' : 'off'}
                </Button>
              </div>
              <div className="mt-6 space-y-2">
                <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="theme-choice">
                  Theme
                </Label>
                <select
                  id="theme-choice"
                  className="min-h-11 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm"
                  defaultValue={general.theme}
                  onChange={(evt) =>
                    patchSettings.mutate({ theme: evt.target.value as SettingsPatchDTO['theme'] })
                  }
                >
                  <option value="system">system</option>
                  <option value="light">light</option>
                  <option value="dark">dark</option>
                </select>
              </div>
            </>
          )}
        </section>
      ) : (
        ''
      )}

      {section === 'shortcuts' ? (
        <section className="rounded-2xl border border-indigo-500/30 bg-black/65 p-5">
          <h2 className="mb-4 text-xl font-semibold text-indigo-100">Shortcuts & upkeep</h2>
          <div className="space-y-6">
            <div>
              <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="toggle-binding">
                Timer toggle
              </Label>
              <Input
                id="toggle-binding"
                className="mt-2 min-h-11"
                spellCheck={false}
                placeholder="Control+Shift+P"
                value={toggleAccel}
                onChange={(evt) => setToggleAccel(evt.target.value)}
              />
              <div className="mt-2 flex gap-2">
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={() => void probe('toggle', toggleAccel)}
                >
                  Probe availability
                </Button>
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="quick-binding">
                Quick importer
              </Label>
              <Input
                id="quick-binding"
                className="mt-2 min-h-11"
                spellCheck={false}
                placeholder="Alt+Shift+Q"
                value={quickAccel}
                onChange={(evt) => setQuickAccel(evt.target.value)}
              />
              <div className="mt-2 flex gap-2">
                <Button
                  className="min-h-11"
                  type="button"
                  variant="outline"
                  onClick={() => void probe('quick', quickAccel)}
                >
                  Probe availability
                </Button>
                <Button className="min-h-11" type="button" onClick={() => persistShortcuts()}>
                  Save bindings
                </Button>
              </div>
              <Button
                className="mt-4 min-h-11 w-full md:w-auto"
                type="button"
                variant="outline"
                onClick={() => void manualUpdaterPing()}
              >
                Ping electron-updater
              </Button>
              <p className="mt-4 text-[11px] text-zinc-500">
                Probes intentionally avoid persisting binds — accelerated pairs hydrate from settings KV.
              </p>
            </div>
          </div>
        </section>
      ) : (
        ''
      )}

      {section === 'data' ? (
        <section className="space-y-8 rounded-2xl border border-zinc-800 bg-gradient-to-br from-black/85 to-emerald-900/30 p-5">
          <div>
            <h2 className="text-xl font-semibold text-white">Bring-your-own sync</h2>
            <p className="text-sm text-emerald-100/85">
              {syncStatus.data === undefined ? (
                <span>Loading sync status…</span>
              ) : (
                <span>
                  {syncStatus.data.enabled ? 'Enabled' : 'Disabled'} · transport{' '}
                  <span className="font-mono text-xs">{syncStatus.data.provider}</span>
                  {' · '}
                  last sync{' '}
                  {syncStatus.data.lastSyncedAtMs === null
                    ? 'never'
                    : new Date(syncStatus.data.lastSyncedAtMs).toLocaleString()}
                  {' · '}
                  open conflicts {syncStatus.data.pendingConflicts.toString()}
                </span>
              )}
            </p>
            <p className="text-[11px] text-emerald-200/65">
              REST uses HTTPS-only <code className="text-indigo-200">POST /sync/push</code> and{' '}
              <code className="text-indigo-200">GET /sync/pull?since=&amp;deviceId=</code>. Supabase expects
              mirrored tables <code className="text-indigo-200">tasks</code>,{' '}
              <code className="text-indigo-200">task_sessions</code>,{' '}
              <code className="text-indigo-200">reflections</code> with the same snake_case columns as SQLite.
            </p>
          </div>
          <form className="space-y-4" onSubmit={onSyncForm}>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm text-zinc-200">
                <input
                  checked={syncEnabledDraft}
                  className="min-h-4 min-w-4"
                  type="checkbox"
                  onChange={(evt) => setSyncEnabledDraft(evt.target.checked)}
                />
                Enable background sync (every 5 minutes)
              </label>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="sync-provider">
                Provider
              </Label>
              <select
                id="sync-provider"
                className="mt-2 min-h-11 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm"
                value={providerDraft}
                onChange={(evt) => setProviderDraft(evt.target.value as typeof providerDraft)}
              >
                <option value="none">none</option>
                <option value="rest">REST (BYO HTTPS server)</option>
                <option value="supabase">Supabase</option>
              </select>
            </div>
            {providerDraft === 'rest' ? (
              <>
                <div>
                  <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="sync-endpoint">
                    Endpoint URL (https)
                  </Label>
                  <Input
                    id="sync-endpoint"
                    autoComplete="url"
                    className="mt-2 min-h-11"
                    placeholder="https://api.example.internal"
                    value={endpoint}
                    onChange={(evt) => setEndpoint(evt.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="sync-token">
                    Bearer token (optional)
                  </Label>
                  <Input
                    id="sync-token"
                    autoComplete="off"
                    className="mt-2 min-h-11"
                    type="password"
                    placeholder="••••••••"
                    value={token}
                    onChange={(evt) => setToken(evt.target.value)}
                  />
                </div>
              </>
            ) : providerDraft === 'supabase' ? (
              <>
                <div>
                  <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="sb-url">
                    Supabase URL
                  </Label>
                  <Input
                    id="sb-url"
                    autoComplete="url"
                    className="mt-2 min-h-11"
                    placeholder="https://xyz.supabase.co"
                    value={supabaseUrl}
                    onChange={(evt) => setSupabaseUrl(evt.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs uppercase tracking-wide text-zinc-400" htmlFor="sb-anon">
                    Supabase anon key
                  </Label>
                  <Input
                    id="sb-anon"
                    autoComplete="off"
                    className="mt-2 min-h-11"
                    type="password"
                    placeholder="public anon key"
                    value={supabaseAnon}
                    onChange={(evt) => setSupabaseAnon(evt.target.value)}
                  />
                </div>
              </>
            ) : (
              <p className="text-xs text-zinc-500">Select REST or Supabase to edit connection fields.</p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button className="min-h-11" disabled={configureSync.isPending} type="submit">
                Save sync settings
              </Button>
              <Button
                className="min-h-11"
                disabled={runSyncNow.isPending || !syncEnabledDraft || providerDraft === 'none'}
                type="button"
                variant="outline"
                onClick={() => runSyncNow.mutate()}
              >
                Sync now
              </Button>
            </div>
          </form>

          <div>
            <h3 className="text-lg font-semibold text-white">Conflict ledger</h3>
            <p className="text-xs text-zinc-400">{rows.length.toString()} open row(s)</p>

            <ul className="mt-6 space-y-6">
              {rows.map((row: SyncConflictListItemDTO) => (
                <li key={row.id} className="rounded-2xl border border-zinc-900 bg-black/85 p-4">
                  <p className="text-xs uppercase tracking-[0.3em] text-zinc-600">
                    {row.tableName} · {row.rowId}
                  </p>
                  <div className="mt-4 grid gap-6 md:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-semibold text-indigo-200">Local</p>
                      <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 text-[11px] text-zinc-100">
                        {JSON.stringify(row.localRow, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-rose-200">Remote</p>
                      <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3 text-[11px] text-zinc-100">
                        {JSON.stringify(row.remoteRow, null, 2)}
                      </pre>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button
                      className="min-h-11"
                      disabled={resolveRow.isPending}
                      type="button"
                      variant="outline"
                      onClick={() => resolveRow.mutate({ id: row.id, resolution: 'mine' })}
                    >
                      Keep mine
                    </Button>
                    <Button
                      className="min-h-11"
                      disabled={resolveRow.isPending}
                      type="button"
                      variant="outline"
                      onClick={() => resolveRow.mutate({ id: row.id, resolution: 'theirs' })}
                    >
                      Take theirs
                    </Button>
                    <Button
                      className="min-h-11"
                      disabled={resolveRow.isPending}
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setMergeConflict(row)
                        setMergeOpen(true)
                      }}
                    >
                      Merge fields…
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            {conflictsQuery.isPending ? <p className="text-xs text-zinc-500">Pulling ledger…</p> : ''}
            {!conflictsQuery.isPending && rows.length === 0 ? (
              <p className="text-xs text-emerald-200">No unresolved merge rows.</p>
            ) : (
              ''
            )}
          </div>
        </section>
      ) : (
        ''
      )}

      <SyncMergeDialog
        busy={resolveRow.isPending}
        conflict={mergeConflict}
        open={mergeOpen}
        onApplyMerged={async (merged) => {
          if (mergeConflict === null) return
          await resolveRow.mutateAsync({ id: mergeConflict.id, resolution: { merged } })
        }}
        onOpenChange={(open) => {
          setMergeOpen(open)
          if (!open) setMergeConflict(null)
        }}
      />
    </div>
  )
}
