## ADR 0005: BYO sync transport and conflict protocol

### Context

Multi-device productivity data (tasks, sessions, reflections) must sync without trusting the renderer process. Operators bring their own transport: a generic HTTPS REST mirror or hosted Supabase tables that reflect the SQLite column layout.

### Decision

1. **Main-process sync engine (`runSync`)** collects `dirty = 1` rows, pushes batches through an adapter interface, merges inbound rows with **last-write-wins** ordering on ledger timestamps (`updated_at`, with sensible fallbacks for sessions/reflections), and breaks ties via **lexicographically smaller `device_id` wins**.
2. **Two adapters:**
   - **REST**: `POST {base}/sync/push` accepts JSON `SyncBatch` (`deviceId`, `since`, `rows`), returns `{ ok, conflicts[] }`; `GET {base}/sync/pull?since&deviceId` returns JSON `SyncBatch`. HTTPS only (`https://`).
   - **Supabase**: `upsert` on tables `tasks`, `task_sessions`, `reflections` with snake_case columns matching SQLite. Conflicts detected when stored `updated_at` (or fallback) exceeds the outgoing row before upsert.
3. **Persisted watermark** lives in SQLite `sync_state.last_synced_at` (milliseconds string). Periodic sync runs **every five minutes** when enabled.

### DDL mirror (hosted side)

Consumers must expose (or replicate) the same snake_case logical shape as SQLite `001_init` + migration `004_sync` for the three synced tables (`device_id`, `dirty`, `updated_at`, etc.).

### Conflict queue

Transport-level rejects (remote newer during push) insert into local `conflicts` with serialized local/remote JSON snapshots. The renderer resolves via IPC: **mine**, **theirs**, or **merged field map** (`dirty = 1` after resolution).

### Consequences

- Server contract is documented in code (`rest.adapter.ts`, `mergeRemote.ts`); anon Supabase keys require customer RLS discipline.
- Stale Electron `better-sqlite3` binaries require `npm rebuild` / `npm run rebuild:native` on Windows builds.
