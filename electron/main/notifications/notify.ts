import { Notification } from 'electron'

export function notifyIfSupported(
  opts: Electron.NotificationConstructorOptions & { silent?: boolean },
  onActivate: () => void,
): void {
  const supported = Notification.isSupported()
  if (!supported) {
    return
  }

  const n = new Notification({
    urgency: opts.urgency,
    subtitle: opts.subtitle,
    body: opts.body,
    silent: opts.silent,
    title: opts.title,
    actions: opts.actions,
    closeButtonText: opts.closeButtonText,
  })

  n.on('click', () => {
    onActivate()
  })

  n.show()
}
