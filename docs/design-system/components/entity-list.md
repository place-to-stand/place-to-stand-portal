# EntityList

`apps/internal/components/sheets/entity-list.tsx`

A sheet's list of related records: a section heading with the + on its right, then one preview card per record 8px below, or a dashed empty state that does what the + does. Every related list uses it: People and Projects and Leads on a company, Companies on a person, Members and the GitHub / Vercel / Supabase links on a project, Tasks, Updates and Email threads on a lead, Time logs on a task, Linked tasks on a time log, Line items on an invoice, Linked invoice and Linked hour block, and a client's Origination (one person: the + hides once set) and Closers.

```tsx
<EntityList
  title='People'
  add={{
    label: 'Add person', // the +'s accessible name
    onAdd: () => setPickerOpen(true), // the + and the empty state both run it
    disabledReason: lockedReason, // disables both, explains on hover
    render: button => (
      // optional: the + as a picker trigger
      <ContactLinkPicker
        trigger={button}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
      />
    ),
  }}
  isEmpty={people.length === 0}
  emptyMessage='No people here yet. Add the ones you know at this company.'
  status={isLoading ? <Skeleton className='h-11 w-full' /> : undefined}
>
  {people.map(person => (
    <ContactRecordRow key={person.id} contact={person} />
  ))}
</EntityList>
```

## Rules

- **The +, the list and the empty state come together.** Never a `SectionAddButton` beside a hand-built heading, and never a clickable empty state without the + above it. (guard: lint `no-restricted-imports`)
- **The empty state is the action.** When adding is allowed, clicking the dashed box does what the + does. When it isn't, both are disabled and the + says why. (guard: review)
- **8px under the heading.** The heading sits 8px above the cards or the empty state, the same as a field label over its control. The + overlaps the heading row, so it never adds height. (guard: review)
- **Rows are preview cards.** `SheetRecordRow` (and its entity variants) by default; any card that reads as one record is fine (time log rows, line items). Cards stack 8px apart. A status badge goes in the card's `badge` prop, never in `actions`: it sits on the right inside the click target, so clicking it opens the record like the name does. `actions` is for controls only (star, remove). (guard: review)
- **Every card is two lines.** The name, then a muted detail line, on every card, so a list reads evenly. `SheetRecordRow` requires `description`, and each entity row has a fallback for when the record has no detail: a person with no job title or email says "No job title", a lead with nobody on it "Unassigned", a company "Company" or "Client", an invoice not issued yet "Not issued yet", a task its project. Name what the record lacks or what it is; never leave the line out. (guard: types)
- **A toggle that marks one record shows on hover on the rest.** The primary contact star (`PrimaryContactToggle`, `components/sheets/primary-contact-toggle.tsx`) is labelled ("★ Primary contact") on the person it marks; on every other card it is a bare star with `RECORD_ROW_HOVER_ACTION_CLASS` (`components/sheets/sheet-record-row.tsx`): hidden until the card is hovered or the star has keyboard focus, always shown on touch screens (`pointer-coarse`), at half strength when disabled. While nobody is marked, every star shows. It is one button in both states, so toggling keeps focus, and it comes first among the actions so its kept space sits at the left end: nothing shifts on hover. Other row actions (LinkedIn, remove) always show. (guard: review)
- **Read-only lists** leave out `add`: the heading and the cards stay, and the empty state is plain. A row that opens another site (a Gmail thread on a lead's Email threads) passes `href` with `external`, so it opens in a new tab. (guard: review)
- **Inline add forms open under the heading.** A form that opens in place from the + (Log update) goes in `inlineForm` with `inlineFormOpen`: it eases open between the heading and the list, and the empty state fades out while it's open. While it's open the + turns into an X (`onInlineFormClose`, labelled Close, `aria-expanded`) that closes it exactly like Cancel. Its buttons are `InlineFormActions` (`components/sheets/inline-form-actions.tsx`): Cancel (outline), then the action with a +, both `size='sm'` ("Post comment", "Log update"; "Save" when editing). Lead Updates and task Comments both work this way; comments show newest first, right under the form. Never render it outside the list. (guard: review)
- **Removing never drops the card.** The ✕ on a card leaves it as "Pending removal" with Undo until Save, through `SheetRecordRow`'s `pendingRemoval` prop (dims the card, says Pending removal or your `note`, swaps its actions for Undo). Lists track what was removed with `usePendingRemovals` (`components/sheets/use-pending-removals.ts`); Undo is the list's own add. No confirm dialog and no toast; only the Save result toasts. Every sheet list removes this way: company People, person Companies, project Members and GitHub / Vercel / Supabase, client Origination and Closers, time log Linked tasks, task Attachments, invoice Line items (a line pending removal shows its description and amount, drops out of the totals and is skipped by validation; at least one line must stay). A pending card stays exactly where it was, through removal and Undo. Records that delete themselves at once (a comment) keep their confirm. The browser test `e2e/tests/pending-removal.spec.ts` covers it, but CI does not run it yet. (guard: review)
- **`status`** replaces the body while loading or after a failed load. (guard: review)
- **`titleAddon`** sits after the title (a count badge, "3h logged"). Don't put a count next to the +. (guard: review)

Comments stays its own thing (a thread with an inline composer) but uses `SheetSection list` for the same 8px heading.
