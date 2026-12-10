'use client'

import { useRef } from 'react'
import { Check, Copy, Download, ScrollText } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import { DropdownMenuItem } from '@placetostand/ui/dropdown-menu'

import { useCopyTick } from '@/lib/clipboard/use-copy-tick'

import { MsReportMarkdown } from './ms-parts'

/** "Acme Web" on 2026-12-10 → "acme-web-report-2026-12-10.md". */
function fileName(contract: string, startedAt: string) {
  const slug = contract
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `${slug || 'managed-services'}-report-${startedAt.slice(0, 10)}.md`
}

function download(markdown: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** The run sheet's Actions item that opens the full report. */
export function ReportMenuItem({ onOpen }: { onOpen: () => void }) {
  return (
    <DropdownMenuItem onClick={onOpen}>
      <ScrollText />
      View/download full report
    </DropdownMenuItem>
  )
}

/** The full report, rendered, with a Markdown download. */
export function ReportDialog({
  open,
  onOpenChange,
  markdown,
  contractName,
  startedAt,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  markdown: string
  contractName: string
  startedAt: string
}) {
  const name = fileName(contractName, startedAt)
  const { copied, copy } = useCopyTick(markdown)
  // Focus starts on Close: left to the dialog, it lands on the report's
  // first link and scrolls the preview down to it.
  const close = useRef<HTMLButtonElement>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className='flex max-h-[85vh] flex-col sm:max-w-3xl'
        initialFocus={close}
      >
        <DialogHeader>
          <DialogTitle>Full report</DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <div className='-mx-6 min-h-0 flex-1 overflow-y-auto border-y px-6 py-4'>
          <MsReportMarkdown markdown={markdown} />
        </div>
        <DialogFooter>
          <Button
            ref={close}
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          <Button type='button' variant='outline' onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? 'Copied' : 'Copy Markdown'}
          </Button>
          <Button type='button' onClick={() => download(markdown, name)}>
            <Download aria-hidden />
            Download Markdown
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
