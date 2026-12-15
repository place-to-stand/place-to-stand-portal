import { listColumnsFor } from '@/lib/list-columns/columns'

export type InvoiceColumnId =
  | 'number'
  | 'client'
  | 'status'
  | 'total'
  | 'hours'
  | 'issued'
  | 'share'

/** The Invoices list's columns. The client takes the room left over. */
export function invoiceListColumns() {
  return listColumnsFor<InvoiceColumnId>([
    // Wide enough for the icon and INV-0000 (or Draft), with room for a
    // fifth digit.
    {
      id: 'number',
      label: 'Invoice #',
      sort: 'number',
      width: 128,
      pinned: true,
    },
    {
      id: 'client',
      stretch: true,
      label: 'Client',
      sort: 'client',
      width: 240,
    },
    { id: 'status', label: 'Status', sort: 'status', width: 104 },
    // The right padding keeps the amount clear of the next column, wherever
    // the person moves either.
    {
      id: 'total',
      label: 'Total',
      sort: 'total',
      width: 112,
      align: 'right',
      headClassName: 'md:pr-2',
    },
    { id: 'hours', label: 'Hours', sort: 'hours', width: 104 },
    { id: 'issued', label: 'Issued', sort: 'issued', width: 120 },
    { id: 'share', label: 'Share link', sort: 'share', width: 168 },
  ])
}
