# WidgetRecordRow

`apps/internal/components/ui/widget-record-row.tsx`

One record in a Home widget list: My tasks, My aging leads, My time logs and Recent items. The record's entity icon in its colour, the name, a muted detail line and an optional value on the right (a task's status, a log's hours, a lead's days since contact). Rows sit in a `ul` with `divide-y`, edge to edge in the widget.

```tsx
<WidgetRecordRow
  entity='task'
  title={task.title}
  subtitle={<WidgetRecordRowText>Online store</WidgetRecordRowText>}
  trailing={<Badge variant='outline'>On deck</Badge>}
  open={{ sheet: { entity: 'task', id: task.id } }} // or { onClick, disabled }
  label={`View task: ${task.title}`}
/>
```

- **Every row has two lines.** A record with no detail of its own says what it is ("Company", "Client · Prepaid"), so rows line up. (guard: types, `subtitle` is required)
- **One look for every widget list.** A new Home list of records uses this row, never its own. (guard: review)
- **Links on the detail line stay links.** The row's click target is an overlay; put `MetaLink`s on the detail line with `pointer-events-auto relative z-20` and separate pieces with `WidgetRecordRowSeparator`. (guard: review)
