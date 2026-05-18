import fs from 'node:fs'
import path from 'node:path'
import cron from 'node-cron'

import { app } from 'electron'

import { getDbPath, openDatabase } from './connection'

import { log } from '../logger'

export function backupsFolder(): string {
  return path.join(app.getPath('userData'), 'backups')
}

function pruneOlderThanSeven(): void {
  const dir = backupsFolder()
  if (!fs.existsSync(dir)) return
  fs.readdirSync(dir)
    .filter((f) => f.startsWith('disciplineos-') && f.endsWith('.db'))
    .map((f) => ({ f, stamp: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.stamp - a.stamp)
    .slice(7)
    .forEach((row) => fs.rmSync(path.join(dir, row.f), { force: true }))
}

export function cloneDatabaseCopy(destinationFile: string): void {
  const db = openDatabase()
  db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').run()
  fs.copyFileSync(getDbPath(), destinationFile)
}

export function backupNowManual(): { path: string } {
  fs.mkdirSync(backupsFolder(), { recursive: true })
  const stamp = new Date().toISOString().slice(0, 10)
  const dst = path.join(backupsFolder(), `disciplineos-${stamp}.db`)
  cloneDatabaseCopy(dst)
  pruneOlderThanSeven()
  log.info(`Manual backup copied to ${dst}`)
  return { path: dst }
}

export function nightlyBackupCron(): ReturnType<typeof cron.schedule> {
  return cron.schedule('0 2 * * *', () => {
    try {
      fs.mkdirSync(backupsFolder(), { recursive: true })
      const stamp = new Date().toISOString().slice(0, 10)
      const dst = path.join(backupsFolder(), `disciplineos-${stamp}.db`)
      cloneDatabaseCopy(dst)
      pruneOlderThanSeven()
      log.info(`Backed up SQLite to ${dst}`)
    } catch (err) {
      log.error('Cron backup failed', err)
    }
  })
}
