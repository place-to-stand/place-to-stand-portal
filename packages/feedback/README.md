# @placetostand/feedback

A feedback widget for client websites. A corner button (or the site's own menu
item) opens a panel that takes a screenshot of the page, lets the visitor mark
it up (box, arrow, blur, note) and sends a bug, request or question to the
portal, where it lands in Feedback.

Private for now: the internal portal uses it for its own Send feedback. It will
be published once a client site runs it.

```tsx
import { FeedbackWidget } from '@placetostand/feedback'

;<FeedbackWidget
  projectKey='<the project id, from its Feedback tab>'
  endpoint='https://portal.example.com/api/feedback'
/>
```

Without React, `mountFeedbackWidget(props)` renders it and returns a function
that removes it.

- **Who is sending:** pass `reporter={{ name, email }}` when the site knows;
  otherwise the panel asks, both optional.
- **Opening it yourself:** `trigger='none'` with `open` and `onOpenChange`.
- **Theme:** `colorScheme` (`auto`, `light`, `dark`) and `theme` (accent,
  background, text, muted, border, radius, font, pen). The widget renders in a
  shadow root, so the site's styles never reach it.
- **Session replay:** reads PostHog from `window.posthog`; pass
  `sessionReplay` to supply it another way.
- **Allowed websites:** the portal refuses reports from any website not listed
  on the project's Feedback tab (or its linked Vercel domains).

Screenshots are drawn from the page itself (`modern-screenshot`). Where that
can't read the page, "Take one from your screen" asks the browser for a screen
capture instead.
