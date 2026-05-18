import * as React from 'react'

import { cn } from '@/lib/utils'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'flex h-11 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-50',
      'shadow-sm placeholder:text-zinc-500 motion-reduce:transition-none',
      'disabled:cursor-not-allowed disabled:opacity-50 min-h-11',
      'focus-ring',
      className,
    )}
    {...props}
  />
))
Input.displayName = 'Input'
