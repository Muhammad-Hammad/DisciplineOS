import type { ReactElement } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export type KeyboardShortcutsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const rows: ReadonlyArray<{ keys: string; action: string }> = [
  { keys: 'N', action: 'Open quick add task' },
  { keys: 'T', action: 'Go to today dashboard' },
  { keys: 'D', action: 'Dashboard' },
  { keys: 'C', action: 'Calendar' },
  { keys: 'A', action: 'Analytics' },
  { keys: '/', action: 'Focus reflection search' },
  { keys: 'Space', action: 'Pause or resume active timer' },
  { keys: 'Escape', action: 'Dismiss focused dialog' },
  { keys: 'Shift + ?', action: 'Open this cheatsheet' },
]

export default function KeyboardShortcutsDialog(props: KeyboardShortcutsDialogProps): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto border-zinc-800 bg-zinc-950 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Press Shift and ? anytime except while typing inside a field.
          </DialogDescription>
        </DialogHeader>
        <table className="mt-4 w-full text-left text-sm text-zinc-200">
          <thead className="text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="py-2 pr-4 font-medium">Shortcut</th>
              <th className="py-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.keys} className="border-t border-zinc-800">
                <td className="py-2 pr-4 font-mono text-xs text-indigo-200">{row.keys}</td>
                <td className="py-2 text-xs text-zinc-300">{row.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  )
}
