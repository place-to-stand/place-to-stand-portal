---
'@placetostand/ui': minor
---

Badge: text ends in "…" when the badge is squeezed. Each run of text now sits in its own `truncate` span inside the badge (icons stay whole), and the badge never grows past its container (`max-w-full min-w-0`). A badge still doesn't shrink in a flex row unless you pass `shrink`. If your CSS or tests reach the badge's text as its direct text (`[data-slot=badge]` text, `firstChild`), look one span deeper.
