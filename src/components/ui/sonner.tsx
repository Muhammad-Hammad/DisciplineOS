import type { ReactElement } from 'react'
import { Toaster as Sonner } from 'sonner'

export function Toaster(): ReactElement {
  return (
    <Sonner
      position="top-center"
      theme="dark"
      toastOptions={{
        style: {
          background: '#09090b',
          color: '#fafafa',
          border: '1px solid rgb(39 39 42)',
        },
      }}
    />
  )
}
