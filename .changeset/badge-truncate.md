---
'@placetostand/ui': patch
---

Badge: text ends in "…" when the badge is squeezed. The badge never grows past its container (`max-w-full`), and its text runs sit in a `truncate` span; icons stay whole. A badge still doesn't shrink in a flex row unless you pass `shrink`.
