# Switch, checkbox and segmented control

On/off controls: `Switch` for settings-style toggles and `Checkbox` for selection and form booleans. From `@placetostand/ui/switch` and `@placetostand/ui/checkbox`.

**Switch:** `rounded-full`, `h-[1.15rem] w-8` (`size="sm"`: `h-3.5 w-6`); checked track `emerald-500` (a fixed palette color, not a token), unchecked `bg-input` (dark `input/80`); thumb `size-4` `bg-background` (dark: `foreground` off, white on).

**Checkbox:** `size-4 rounded-[4px] border-input shadow-xs`; checked `bg-primary border-primary` with a 14px Check in `primary-foreground`; partly checked (`indeterminate`, a select-all box over some ticked rows) is the same fill with a 14px Minus.

**Rules:** pair each with a `Label`; state styles use Base UI's `data-checked`/`data-unchecked`. Inside a sheet, bind to the form and apply on Save; a toggle in a table row may apply instantly. (guard: review)

**Segmented control:** one of a few options that is a form value (a choice of a few values that is a form field). From `@placetostand/ui/segmented-control`: a Base UI radio group drawn as the Tabs pill (`bg-muted h-9 rounded-lg p-[3px]`; the chosen option `bg-background shadow-sm`, dark `bg-input/30 border-input`), arrow keys move, Space picks. The chosen option's background is one highlight that slides to the option picked and resizes to fit it (200ms, ease-out; still for reduced motion). Tabs keep their instant switch. A locked one keeps the chosen option readable and explains itself with `DisabledFieldTooltip`. To change what a page or sheet shows, use Tabs instead; it never navigates.
