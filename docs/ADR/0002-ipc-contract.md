# ADR 0002 — IPC contract (single Api type + Zod)

## Status

Accepted

## Context

Electron IPC strings are easy to mistype and silently break across refactors. Raw `ipcRenderer.invoke` in the renderer invites unbounded payloads.

## Decision

- **Single source of truth:** `electron/shared/api.ts` declares the `Api` shape consumed by preload and implemented by main handlers.
- **Zod at every boundary:** Each handler parses unknown input with the shared schema for that channel before touching SQLite or adapters.
- **No raw ipc in renderer:** Preload wraps `invoke` with typed functions so React never imports `ipcRenderer`.
- **ContextBridge over raw channels:** `contextBridge.exposeInMainWorld('api', …)` exposes a stable surface; tests can mock `window.api` without patching Electron internals.
- **Contract tests:** Imports of `Api` / channel constants in preload vs `register.ts` stay aligned through TypeScript; breaking a channel name fails compilation.

## Consequences

- Adding IPC requires updating `ipcChannels.ts`, Zod schema, handler, preload wiring, and `Api` once.
- Malformed payloads fail fast with Zod errors instead of corrupting rows.
