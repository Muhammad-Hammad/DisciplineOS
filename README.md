# DisciplineOS

## What it is

DisciplineOS is an offline-first Electron desktop app that treats focus time as a first-class commitment: a Node-backed scheduler owns the pomodoro state machine and SQLite ledger while the React renderer runs sandboxed behind a typed `contextBridge` API. The core problem it targets is brittle “tab in browser” productivity: browser timers sleep unpredictably, notifications fight for attention without binding to real work sessions, and local data is scattered across extensions. DisciplineOS centralizes scheduling, presence sampling, and reflection capture in the main process so ritual and auditability stay coherent across sleep, sync, and crash recovery.

## Install

### Windows

```bash
npm install
```

Native module `better-sqlite3` requires MSVC build tools on Windows. Install [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with “Desktop development with C++” (or the standalone C++ workload) before `npm install` if compilation fails.

### Linux

```bash
npm install
```

For desktop notifications, many distros need `libnotify` (package name varies: `libnotify`, `libnotify-bin`). Install from your distro repositories if Electron `Notification.isSupported()` is false in logs.

### macOS

```bash
npm install
```

Xcode Command Line Tools are usually sufficient for `better-sqlite3`.

## Dev

```bash
npm run dev
```

Starts the electron-vite dev loop: Vite HMR for the renderer, auto-restart for main and preload when those TypeScript graphs change.

Production packaging:

```bash
npm run build
```

Intermediate compile without installer packaging:

```bash
npm run build:electron
```

## Architecture

```mermaid
flowchart LR
    subgraph MainProcess [Main process Node]
        Scheduler[Scheduler 5s tick]
        SQLite[better-sqlite3 WAL]
        Tray[Tray]
        Notif[Notifications]
        Idle[powerMonitor idle 60s]
        Hotkeys[globalShortcut]
        Updater[electron-updater]
        PowerMon[powerMonitor suspend or resume]
        Scheduler --> SQLite
        Idle --> SQLite
        Scheduler --> Notif
        Scheduler --> Tray
        PowerMon --> Scheduler
    end
    subgraph Preload [Preload sandboxed bridge]
        Bridge["contextBridge expose api"]
    end
    subgraph Renderer [Renderer React 18 sandboxed]
        UI[Routes and components]
        Query[TanStack Query]
        Query --> Bridge
    end
    Bridge <-->|invoke or on| Scheduler
```

## Scheduler design

The scheduler wakes every five seconds (`tickMs = 5000`), compares wall time to `phaseEndsWallMs`, and rolls pomodoro segments when elapsed. Large jumps in wall time without a pause flag trigger `maybeDriftReconcile` to stretch the active phase end when drift exceeds ninety seconds (lid-close and VM suspend scenarios). Pomodoro planning is pure math in `pomodoroMachine.ts`; `Scheduler` persists sessions through `task_sessions` rows and drives reflection windows with `globalThis.setTimeout` so Vitest fake timers can advance the five-minute reflection deadline.

## Idle detection per OS

`powerMonitor.getSystemIdleTime` returns **seconds** the user has been idle (keyboard or mouse). On Windows and X11 this is generally reliable for AFK; on macOS it follows the same Electron binding with the usual caveat that some background services can reset idle. The sampler in `idleMonitor.ts` inserts one-minute rows into `presence_log`; gap analysis lives in `presenceMaxGapMs` for correlating missed work windows with long idle stretches.

## Sync (optional)

Optional bring-your-own sync uses Last-Write-Wins with lexicographic `device_id` tie-breaking; see [docs/ADR/0005-sync-protocol.md](docs/ADR/0005-sync-protocol.md).

- **Supabase:** set URL and anon key under Settings → Data (or env defaults), provider `supabase`.
- **Self-hosted REST:** HTTPS base only, `POST {base}/sync/push` with `SyncBatch`, `GET {base}/sync/pull?since=…&deviceId=…` returning the same wire shape.

## Signing setup

`electron-builder.yml` reads signing secrets from the environment.

**Windows EV / Authenticode:** `CSC_LINK` path to certificate, `CSC_KEY_PASSWORD` for the key.

**macOS notarization:** `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, plus usual `APPLE_TEAM_ID` as required by your builder config when you wire notarization.

These plug into electron-builder’s signing hooks; adjust `electron-builder.yml` to match your CI secret names.

## Native module troubleshooting

On Windows after switching Node or Electron major versions, run:

```bash
npm run rebuild:native
```

This runs `electron-rebuild` for `better-sqlite3`. Vitest executes main-process TypeScript against Node’s ABI while packaged apps use Electron’s ABI; if native tests fail after an Electron upgrade, rebuild first, then re-run `npm run test:unit`.

## Folder map

```
electron/
  main/           Node main process: scheduler, DB, IPC, sync
  preload/        contextBridge surface
  shared/         Api types, Zod schemas, IPC channels
src/              React renderer (TanStack Router/Query)
resources/        Packaged static assets when used
docs/ADR/         Architecture decision records
```

## Tests

| Command | Purpose |
| --- | --- |
| `npm run test:unit` | Vitest unit and repository tests |
| `npm run test:coverage` | Same with v8 thresholds on scheduler + core idle files |
| `npm run test:e2e` | Playwright Electron smoke (`test/e2e/smoke.spec.ts`) |
| `npm test` | Unit tests then Playwright |

E2E requires a built main bundle (`npm run build:electron`) and an interactive session. Set `SKIP_E2E=1` to skip the smoke test when packaging headless agents.

## License

MIT
