# ADR 0004 — Testing strategy

## Status

Accepted

## Context

Desktop correctness mixes deterministic logic (pomodoro math), native glue (SQLite, notifications), and OS-dependent behavior (sleep, idle, permission prompts).

## Decision layers

### Vitest (Node)

- **Pure logic & repositories:** `better-sqlite3` against `:memory:` databases for task/session/reflection/sync conflict coverage without disk I/O.
- **Scheduler & idle:** Focused coverage on `scheduler.ts`, `pomodoroMachine.ts`, and `missedClassifier.ts` with mocked Electron modules where necessary.
- **Sync engine & adapters:** REST adapter tests stub `fetch`; engine tests exercise merge rules.

Coverage thresholds (see `vitest.config.ts`) apply to `scheduler.ts`, `pomodoroMachine.ts`, and `missedClassifier.ts` as the minimum bar for release confidence.

### Playwright Electron

- **`test/e2e/smoke.spec.ts`** launches the packaged app entry with a throwaway `--user-data-dir`, walks onboarding, asserts the Today rail shows the seeded demo task.
- Requires `npm run build:electron` (or an equivalent `dist-electron` output) **and** a graphical environment. Headless Linux CI agents typically skip or fail; set `SKIP_E2E=1` when only verifying unit layers.

### Manual smoke matrix (each release)

Run on **Windows**, **macOS**, and **Linux** where applicable.

1. **Pomodoro crossing sleep:** Start a pomodoro, close laptop lid for two minutes, reopen, confirm phase timing reconciles and no duplicate sessions appear in SQLite / Today list.
2. **Real-world idle:** Walk AFK for ten minutes during an upcoming slot with notifications enabled; confirm classification matches expectation (presence log rows visible in dev tools / DB inspection if diagnosing).
3. **Notification permission (macOS):** First launch or reset notifications, accept prompt, ensure work-start and completion notifications deliver and clicking opens the reflection path.
4. **Tray interaction:** Minimize-to-tray toggle, verify tray menu states match running vs idle scheduler.
5. **Sync (if enabled):** Toggle REST or Supabase credentials, run “Sync now,” verify Settings conflict list and `last_synced_at` advance; resolve a synthetic conflict row.
6. **Updater path (staging):** Optional tag build on a fork / local feed — confirm download deferral and restart prompt do not corrupt DB (time-boxed manual check).

Automating items 1–3 safely is unreliable across VMs; they remain human-gated until dedicated device farms exist.

## Consequences

- CI usually runs Vitest only; Playwright is opt-in per matrix row.
- Release owners own the manual checklist sign-off for OS coverage gaps.
