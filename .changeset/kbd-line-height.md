---
'@placetostand/ui': patch
---

Kbd: drop `leading-none`, so a key keeps the line height of its text size. tailwind-merge 3.7.0 used to strip that class; 3.7.1 keeps it, which made keys 12px tall instead of 16px.
