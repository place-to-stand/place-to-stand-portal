---
'@placetostand/ui': minor
---

Two date helpers in `@placetostand/ui/dates` for wall-clock times in the company time zone: `companyWallTimeToDate(date, time)` turns a `YYYY-MM-DD` date and `HH:MM` time into the instant they happen (right across a DST change), and `companyWallTime(instant)` turns an instant back into that date and time.
