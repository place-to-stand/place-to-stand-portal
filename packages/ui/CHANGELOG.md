# @placetostand/ui

## 0.2.0

### Minor Changes

- 3f117bd: Badge: text ends in "…" when the badge is squeezed. Each run of text now sits in its own `truncate` span inside the badge (icons stay whole), and the badge never grows past its container (`max-w-full min-w-0`). A badge still doesn't shrink in a flex row unless you pass `shrink`. If your CSS or tests reach the badge's text as its direct text (`[data-slot=badge]` text, `firstChild`), look one span deeper.
- 2c22f61: Two date helpers in `@placetostand/ui/dates` for wall-clock times in the company time zone: `companyWallTimeToDate(date, time)` turns a `YYYY-MM-DD` date and `HH:MM` time into the instant they happen (right across a DST change), and `companyWallTime(instant)` turns an instant back into that date and time.
- 780f1e0: Popups can render into a container you choose: wrap a part of the page in `PopupContainerProvider` (from `@placetostand/ui/popup-container`) and its tooltips, menus, popovers, selects and dialogs render there instead of at the end of `document.body`. Useful for a widget drawn in a shadow root or a modal `<dialog>`.
- 41b3783: `SegmentedControl` options take an optional `tooltip`, shown above the option on hover or focus to say what choosing it does. The feedback widget's bundled styles include it.

### Patch Changes

- 04f665f: Kbd: drop `leading-none`, so a key keeps the line height of its text size. tailwind-merge 3.7.0 used to strip that class; 3.7.1 keeps it, which made small (`size='sm'`) keys 12px tall instead of 16px.

  Since tailwind-merge 3.7.1, a text size passed to `Label`, `CardTitle`, `DialogTitle`, `AlertTitle` or `AlertDescription` no longer removes the component's own `leading-*`. Pass a matching `leading-*` with the size (for example `text-xs leading-4`) to keep the line height you had before.

- 0e51461: Require lucide-react 1.84 or newer.
- 780f1e0: `SegmentedControl`'s highlight now slides to the option picked and resizes to fit it, instead of jumping. It stays still for people who ask for reduced motion.

## 0.1.2

### Patch Changes

- e2b6e36: Update lucide-react to 1.77 and tailwind-merge to 3.7.1.

## 0.1.1

### Patch Changes

- efed3eb: Export `./package.json`, so tools and bundlers can read the package's version.

## 0.1.0

### Minor Changes

- fedf70e: First release: the React components and Tailwind theme behind the Place To Stand portals, on Base UI. Import the theme, `@source` the package, and override any color token for your own brand.
