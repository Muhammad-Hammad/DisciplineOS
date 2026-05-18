/**
 * Playwright drives a real Electron process. This suite may fail when:
 * - `dist-electron/` is missing (run `npm run build:electron` first), or
 * - no graphical session is available (typical Linux CI headless agents).
 * See `docs/ADR/0004-testing-strategy.md` for the manual release matrix.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test, _electron } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(here, '..', '..')

test.describe('app smoke', () => {
  test('first run: onboarding, seed demo, today list', async () => {
    test.skip(process.env.SKIP_E2E === '1', 'SKIP_E2E=1')

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'disciplineos-e2e-'))

    const app = await _electron.launch({
      cwd: root,
      args: ['.', `--user-data-dir=${tmp}`],
      env: {
        ...process.env,
        NODE_ENV: 'test',
      },
    })

    try {
      const page = await app.firstWindow({ timeout: 120_000 })

      await page.waitForURL(/\/onboarding/i, { timeout: 60_000 })

      for (let i = 0; i < 6; i += 1) {
        await page.getByRole('button', { name: 'Continue' }).click()
      }
      await page.getByRole('button', { name: /Finish \+ seed demo/ }).click()

      await expect(page.getByRole('heading', { level: 2, name: 'Today' })).toBeVisible({
        timeout: 60_000,
      })
      await expect(page.getByText('Demo focus sprint')).toBeVisible()

      const url = page.url()
      expect(url.includes('/dashboard') || url.endsWith('/') || url.includes('localhost')).toBe(true)
    } finally {
      await app.close()
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
