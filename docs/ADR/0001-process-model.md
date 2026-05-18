# ADR 0001 — Process model (main owns truth, renderer sandbox)

## Status

Accepted

## Context

DisciplineOS orchestrates pomodoro timing, SQLite persistence, OS notifications, tray state, idle sampling, hotkeys, and optional sync. Doing any of that in the renderer would duplicate trust boundaries browsers already fail: arbitrary JavaScript could tamper with timers, exfiltrate the database path, or spoof IPC payloads.

## Decision

- **All authority lives in the main process.** The scheduler, migrations, repositories, sync engine, backups, and OS integrations run only in Node’s main world.
- **Renderer is treated as hostile:** `contextIsolation`, `sandbox`, and **no** `nodeIntegration` on `BrowserWindow`. The React app is a normal untrusted UI surface.
- **Preload is the only bridge:** a single `window.api` object exposed through `contextBridge.exposeInMainWorld` replaces raw `ipcRenderer` access.
- **WebContents hygiene:** `webContents` handlers (e.g. `will-navigate`, `did-fail-load`) reject unexpected navigation and surface failures so the UI cannot silently frame remote content.

## Consequences

- Every feature that needs files, sockets, or native timers must be implemented or delegated in main. Renderer-only shortcuts are disallowed.
- IPC payload validation with Zod happens **before** database writes, keeping the contract honest even if preload is compromised.
- UI complexity stays in React; domain integrity stays in main.
