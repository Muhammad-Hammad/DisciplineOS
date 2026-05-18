import electronLog from 'electron-log'

electronLog.transports.file.maxSize = 5 * 1024 * 1024

export const log = electronLog
