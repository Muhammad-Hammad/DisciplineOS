import type { SettingsDTO } from '../../shared/schemas/settings.schema'

import { log } from '../logger'

import type { SyncAdapter } from './SyncAdapter'
import { createRestSyncAdapter } from './rest.adapter'
import { createSupabaseSyncAdapter } from './supabase.adapter'

export function createSyncAdapter(settings: SettingsDTO): SyncAdapter | null {
  if (!settings.syncEnabled) {
    return null
  }

  switch (settings.syncProvider) {
    case 'none':
      return null
    case 'rest': {
      const endpoint = (
        settings.syncEndpoint ??
        process.env['DISCIPLINEOS_SYNC_REST_URL'] ??
        ''
      ).trim()
      if (!endpoint.startsWith('https://')) {
        log.warn('[sync] REST adapter disabled — endpoint must use https://')
        return null
      }
      const configured =
        typeof settings.syncToken === 'string' ? settings.syncToken.trim() : ''
      const fallbackRaw = process.env['DISCIPLINEOS_SYNC_REST_TOKEN']
      const fallback =
        typeof fallbackRaw === 'string' ? fallbackRaw.trim() : ''

      const token =
        configured.length > 0
          ? configured
          : fallback.length > 0
            ? fallback
            : null
      try {
        return createRestSyncAdapter(endpoint, token)
      } catch (e: unknown) {
        log.warn('[sync] failed to construct REST adapter', e)
        return null
      }
    }
    case 'supabase': {
      const url = (
        settings.syncSupabaseUrl ??
        process.env['DISCIPLINEOS_SUPABASE_URL'] ??
        ''
      ).trim()
      const anon = (
        settings.syncSupabaseAnonKey ??
        process.env['DISCIPLINEOS_SUPABASE_ANON_KEY'] ??
        ''
      ).trim()
      if (url.length === 0 || anon.length === 0) {
        log.warn('[sync] Supabase adapter disabled — missing URL or anon key')
        return null
      }
      try {
        return createSupabaseSyncAdapter(url, anon)
      } catch (e: unknown) {
        log.warn('[sync] failed to construct Supabase adapter', e)
        return null
      }
    }
    default:
      return null
  }
}
