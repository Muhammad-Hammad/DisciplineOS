import BetterSqlite3 from 'better-sqlite3'
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

import type { SQLiteDatabase } from './sqlite'

let dbSingleton: SQLiteDatabase | null = null

export function getDbPath(): string {
  return path.join(app.getPath('userData'), 'disciplineos.db')
}

export function openDatabase(): SQLiteDatabase {
  if (dbSingleton) return dbSingleton

  const userData = app.getPath('userData')
  fs.mkdirSync(userData, { recursive: true })

  const dbPath = getDbPath()
  const db = new BetterSqlite3(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')

  dbSingleton = db
  return db
}

export function closeDatabase(): void {
  if (!dbSingleton) return
  dbSingleton.close()
  dbSingleton = null
}
