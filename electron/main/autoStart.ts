import AutoLaunch from 'auto-launch'
import { app } from 'electron'

import { log } from './logger'

let cachedClient: InstanceType<typeof AutoLaunch> | null = null

function client(): InstanceType<typeof AutoLaunch> {
  cachedClient ??= new AutoLaunch({
    name: 'DisciplineOS',
    path: app.getPath('exe'),
    isHidden: false,
  })
  return cachedClient
}
export async function configureAutoLaunch(enabled: boolean): Promise<void> {
  if (!app.isPackaged) {
    log.debug('auto-launch skipped in development builds')
    return
  }

  try {
    if (enabled) {
      await client().enable()
    } else {
      await client().disable()
    }
  } catch (err) {
    log.error('auto-launch toggle failed', err)
  }
}
