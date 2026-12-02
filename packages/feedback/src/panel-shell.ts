/**
 * The box the panel draws in: the form, then the thank-you in the same place,
 * so sending reads as the panel finishing rather than a new box appearing.
 */
export const PANEL_SHELL =
  'bg-popover text-popover-foreground fixed bottom-4 flex max-h-[calc(100dvh-2rem)] w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-4 overflow-y-auto rounded-xl border p-4 shadow-(--popover-shadow) data-[side=left]:left-4 data-[side=right]:right-4 max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]'
