import type { BrowserWindow } from 'electron'

import { IPC_CHANNELS } from './ipc/channels'
import { log } from './logger'

let mainWindow: BrowserWindow | null = null

export function setMainWindow(win: BrowserWindow | null): void {
  mainWindow = win
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function broadcast(channel: string, payload: unknown): void {
  const wc = mainWindow?.webContents
  if (!wc || wc.isDestroyed()) {

    log.debug(`broadcast skipped (no renderer): ${channel}`)





    return
  }
  wc.send(channel, payload)
}

export function broadcastRenderer(event: keyof typeof IPC_CHANNELS.renderer, payload: unknown): void {
  broadcast(IPC_CHANNELS.renderer[event], payload)
}
