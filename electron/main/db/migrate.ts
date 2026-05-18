import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { log } from '../logger'

import type { SQLiteDatabase } from './sqlite'

const here = path.dirname(fileURLToPath(import.meta.url))

function listMigrationFiles(): string[] {
  const dir = path.join(here, 'migrations')
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b))
}

function getSchemaVersion(db: SQLiteDatabase): number {
  const row = db
    .prepare(`SELECT value FROM settings_kv WHERE key = ?`)
    .get('schema_version') as { value: string } | undefined
  if (!row) return 0
  const parsed = Number.parseInt(row.value, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

function setSchemaVersion(db: SQLiteDatabase, version: number): void {
  db.prepare(
    `INSERT INTO settings_kv(key, value) VALUES(?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run('schema_version', String(version))
}

function ensureSettingsTableExists(db: SQLiteDatabase): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings_kv (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)
}

export function runMigrations(db: SQLiteDatabase): void {
  ensureSettingsTableExists(db)
  const files = listMigrationFiles()
  const current = getSchemaVersion(db)

  const apply = db.transaction(() => {
    for (const [index, file] of files.entries()) {
      const nextVersion = index + 1
      if (nextVersion <= current) continue
      const sql = fs.readFileSync(path.join(here, 'migrations', file), 'utf8')
      db.exec(sql)
      setSchemaVersion(db, nextVersion)
      log.info(`Applied migration ${file} -> schema v${String(nextVersion)}`)
    }
  })

  apply()
}
