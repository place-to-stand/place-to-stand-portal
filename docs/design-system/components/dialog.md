# Dialog

A centered modal for confirmations and short focused tasks, on Base UI Dialog. From `@placetostand/ui/dialog`, with `AlertDialog` and `ConfirmDialog` built on the same look.

**Look:** `bg-background border rounded-lg p-6 shadow-lg`, `sm:max-w-lg`, `gap-4`; backdrop `bg-black/70`; fade + zoom from 95% in 200ms. `DialogTitle` `text-lg leading-none font-semibold`; `DialogDescription` text-sm muted; `DialogFooter` stacks on mobile, `sm:flex-row sm:justify-end gap-2`.

**Use** for confirming destructive or irreversible actions ("Void invoice INV-0142?", "Delete this comment?") and small one-step forms, including over a sheet (link a repo, email an invoice, log time). **Use a Sheet** for creating or editing an entity; a related record opens as its own sheet on top.

**Copy:** title is a question or verb phrase; description says what happens and whether it can be undone; the confirm button repeats the verb and object ("Void invoice"), `destructive` variant.

**Confirm:** every "Are you sure?" is `ConfirmDialog` from `@placetostand/ui/confirm-dialog`; extra body (the monthly close summary) goes in its `children`, below the description. A raw `AlertDialog` is only for the design system specimen. (guard: review)

**Archive never asks first.** Archiving is a soft delete that the toast can undo, so it acts at once and shows "<Entity> archived" with **Undo** (`useArchivedToast`, see `toast.md`): rows, cards, context menus, sheets' Actions menu and the bulk bar alike. A consequence beyond hiding the record (a former client's people lose portal access) goes in that toast's description. Only a record with no restore (a lead update) still confirms, with `ArchiveConfirmDialog` (`components/sheets/archive-confirm-dialog.tsx`): title "Archive <entity>?", body "Archiving <name> hides it from <list>. Its history stays.", confirm button "Archive <entity>". Never a hand-written `ConfirmDialog` titled "Archive…". (guard: lint `pts/archive-confirm`)
