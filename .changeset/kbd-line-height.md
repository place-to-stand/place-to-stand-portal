---
'@placetostand/ui': patch
---

Kbd: drop `leading-none`, so a key keeps the line height of its text size. tailwind-merge 3.7.0 used to strip that class; 3.7.1 keeps it, which made small (`size='sm'`) keys 12px tall instead of 16px.

Since tailwind-merge 3.7.1, a text size passed to `Label`, `CardTitle`, `DialogTitle`, `AlertTitle` or `AlertDescription` no longer removes the component's own `leading-*`. Pass a matching `leading-*` with the size (for example `text-xs leading-4`) to keep the line height you had before.
