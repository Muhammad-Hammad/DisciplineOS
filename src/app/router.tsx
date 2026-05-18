import { useCallback, useEffect, useState, type ReactElement } from 'react'
import {
  Outlet,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  useNavigate,
  type NavigateOptions,
} from '@tanstack/react-router'
import type { NavigatePayload } from '@shared/api'

import KeyboardShortcutsDialog from '@/components/keyboard/KeyboardShortcutsDialog'
import QuickAddDialog from '@/components/tasks/QuickAddDialog'
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts'
import { OPEN_QUICK_ADD_EVENT } from '@/lib/discipline-events'

import DashboardPage from '@/dashboard/DashboardPage'
import AddTaskPage from '@/routes/add'
import AnalyticsPage from '@/routes/analytics'
import CalendarPage from '@/routes/calendar'
import OnboardingPage from '@/routes/onboarding'
import RecapPage from '@/routes/recap.$weekKey'
import SettingsSectionPage from '@/routes/settings.$section'

function applyIpcNavigate(
  navigate: ReturnType<typeof useNavigate>,
  path: NavigatePayload['path'],
): void {
  const normalized = path === '/dashboard' ? '/' : path
  const route = typeof normalized === 'string' ? normalized : String(normalized)

  if (route.startsWith('/recap/')) {
    const weekKey = route.slice('/recap/'.length)
    if (weekKey.length > 0) void navigate({ to: '/recap/$weekKey', params: { weekKey } })
    return
  }

  if (route === '/settings' || route === '/settings/') {
    void navigate({ to: '/settings/$section', params: { section: 'general' } })
    return
  }

  if (route.startsWith('/settings/')) {
    const section = route.slice('/settings/'.length)
    if (section.length > 0) void navigate({ to: '/settings/$section', params: { section } })
    return
  }

  switch (route) {
    case '/':
    case '/calendar':
    case '/analytics':
    case '/add':
    case '/onboarding': {
      void navigate({ to: route })
      return
    }

    default: {
      void navigate({ to: '/' })
      return
    }
  }
}

function AppShell(): ReactElement {
  const navigate = useNavigate()

  const navigateForShortcuts = useCallback((opts: NavigateOptions): void => {
    navigate(opts).catch(() => undefined)
  }, [navigate])

  const [quickOpen, setQuickOpen] = useState(false)

  const [shortcutOpen, setShortcutOpen] = useState(false)

  useEffect(() => {
    return window.api.on.navigate((evt) => {
      applyIpcNavigate(navigate, evt.path)
    })
  }, [navigate])

  useEffect(() => {
    const opener = (): void => {
      setQuickOpen(true)
    }
    window.addEventListener(OPEN_QUICK_ADD_EVENT, opener)
    return (): void => {
      window.removeEventListener(OPEN_QUICK_ADD_EVENT, opener)
    }
  }, [])

  useGlobalShortcuts({
    navigate: navigateForShortcuts,
    openShortcuts: (): void => {
      setShortcutOpen(true)
    },
  })

  return (
    <>
      <Outlet />
      <QuickAddDialog open={quickOpen} onOpenChange={setQuickOpen} />
      <KeyboardShortcutsDialog open={shortcutOpen} onOpenChange={setShortcutOpen} />
    </>
  )
}

const rootRoute = createRootRoute({
  component: AppShell,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: DashboardPage,
})

const dashAlias = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: DashboardPage,
})

const addRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/add',
  component: AddTaskPage,
})

const calendarRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/calendar',
  component: CalendarPage,
})

const analyticsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/analytics',
  component: AnalyticsPage,
})

const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/onboarding',
  component: OnboardingPage,
})

const recapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/recap/$weekKey',
  component: RecapPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/$section',
  component: SettingsSectionPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashAlias,
  addRoute,
  calendarRoute,
  analyticsRoute,
  onboardingRoute,
  recapRoute,
  settingsRoute,
])

export const disciplineRouter = createRouter({
  routeTree,
  history: createMemoryHistory({
    initialEntries: ['/'],
  }),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof disciplineRouter
  }
}
