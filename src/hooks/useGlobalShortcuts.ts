import type { NavigateOptions } from '@tanstack/react-router'

import { useEffect } from 'react'

import { dispatchFocusReflectionSearch, OPEN_QUICK_ADD_EVENT } from '@/lib/discipline-events'

type NavigateLike = (opts: NavigateOptions) => void

function isTypingField(target: EventTarget | null): boolean {
  if (target === null || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.getAttribute('role') === 'textbox' ||
    target.isContentEditable
  )
}

export type UseGlobalShortcutsArgs = {
  navigate: NavigateLike
  openShortcuts: () => void
}

export function useGlobalShortcuts(args: UseGlobalShortcutsArgs): void {
  const { navigate, openShortcuts } = args

  useEffect(() => {
    function jump(path: NavigateOptions['to']): void {
      navigate({ to: path })
    }

    function handler(event: KeyboardEvent): void {
      if (event.key === '?' && event.shiftKey) {
        if (!isTypingField(event.target)) {
          event.preventDefault()
          openShortcuts()
        }
        return
      }

      if (isTypingField(event.target) && event.key !== 'Escape') return
      if (event.altKey || event.ctrlKey || event.metaKey) return

      switch (event.key) {
        case 'n':
        case 'N': {
          event.preventDefault()
          window.dispatchEvent(new CustomEvent(OPEN_QUICK_ADD_EVENT))
          break
        }
        case 't':
        case 'T':
        case 'd':
        case 'D': {
          event.preventDefault()
          jump('/')
          break
        }
        case 'c':
        case 'C': {
          event.preventDefault()
          jump('/calendar')
          break
        }
        case 'a':
        case 'A': {
          event.preventDefault()
          jump('/analytics')
          break
        }
        case '/': {
          event.preventDefault()
          jump('/analytics')
          dispatchFocusReflectionSearch()
          break
        }
        case ' ': {
          event.preventDefault()
          void (async (): Promise<void> => {
            try {
              const snapshot = await window.api.timer.getState()
              if (snapshot.variant === 'running') await window.api.session.pauseTimer()
              else if (snapshot.variant === 'paused') await window.api.session.resumeTimer()
            } catch {
              // noop
            }
          })()
          break
        }
        default:
          break
      }
    }

    window.addEventListener('keydown', handler)
    return (): void => window.removeEventListener('keydown', handler)
  }, [navigate, openShortcuts])
}
