import type { Api } from '../shared/api'

export {}

declare global {
  interface Window {
    readonly api: Api
  }
}
