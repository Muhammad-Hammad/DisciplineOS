export const FOCUS_REFLECTION_SEARCH_EVENT = 'discipline:focus-reflection-search' as const
export const OPEN_QUICK_ADD_EVENT = 'discipline:open-quick-add' as const

export function dispatchFocusReflectionSearch(): void {
  window.dispatchEvent(new CustomEvent(FOCUS_REFLECTION_SEARCH_EVENT))
}

export function dispatchOpenQuickAdd(): void {
  window.dispatchEvent(new CustomEvent(OPEN_QUICK_ADD_EVENT))
}
