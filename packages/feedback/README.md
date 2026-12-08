# @placetostand/feedback

A feedback widget for client websites. A corner button (or the site's own menu
item) opens a panel with a screenshot of the page already attached. The
visitor can add more screenshots or paste and drop images in (up to six), mark
any of them up (draw, arrow, box, text, hide) or remove them, and send a bug,
request or question to the portal, where it lands in Feedback.

It needs a portal to send to: the Place To Stand portal is open source, and
each project in it has a widget key and a list of websites allowed to send.

```tsx
import { FeedbackWidget } from '@placetostand/feedback'

;<FeedbackWidget
  projectKey='<the project id, shown in its project sheet>'
  endpoint='https://portal.example.com/api/feedback'
/>
```

Without React, `mountFeedbackWidget(props)` renders it and returns a function
that removes it.

- **Who is sending:** pass `reporter={{ name, email }}` when the site knows;
  otherwise the panel asks for an email, optional.
- **Opening it yourself:** `trigger='none'` with `open` and `onOpenChange`.
- **Theme:** `colorScheme` (`auto`, `light`, `dark`) and `theme` (accent,
  background, text, muted, border, radius, font, pen). Anything left out keeps
  the `@placetostand/ui` look.
- **Session replay:** reads PostHog from `window.posthog`; pass
  `sessionReplay` to supply it another way.
- **Who gets it:** `recipient` names them in the panel's title ("Send
  feedback to Acme"); without it the title is "Send feedback".
- **After sending:** `onSent(id)` gets the report's id.
- **Allowed websites:** the portal refuses reports from any website not listed
  in the project sheet's Feedback section (or its linked Vercel domains).

## The panel

The panel floats above the page, sheets and dialogs included, without
dimming it: the visitor can keep clicking through the site while it is open,
and drag the panel by its header to see what's under it. Clicking the page
doesn't close it; Close, Cancel and Escape do. The screenshot is taken once
the panel shows, so opening never waits for it.

## Screenshots

Drawn from the page itself (`modern-screenshot`), with the widget left out.
The first is taken as the panel opens. **Add screenshot** puts the panel away
and shows a small bar at the bottom of the page, above everything else
(dialogs and sheets included), so the visitor can get the page ready, take the
next one and repeat: one report can show each step of a flow. Images can also
be pasted into the message box or dropped anywhere on the panel; files that
aren't images are refused with a message. Removing a picture asks first. Password fields, card
fields and anything marked `data-feedback-private` are blurred. Pictures are
only sent with the report, each sized so all six fit in one request. Where the
page can't be drawn, "Capture screen" asks the browser for a screen capture
instead.

A report in progress (message and pictures) is kept in the browser tab, in
IndexedDB, until it is sent or cancelled, so a flow across full page loads
isn't lost; closing the panel keeps it, Cancel throws it away. A site that
loads the widget only when it is opened can check `isFeedbackTucked(projectKey)`
from `@placetostand/feedback/resume` on page load and load it straight away, so
the screenshot bar comes back.

## Console errors

Bug reports can carry what went wrong on the page before the report: console
errors and warnings, uncaught errors and failed requests (method, address,
status), the last 50. Request and response bodies and `console.log` are never
kept. Tokens, keys, secret-looking values, email addresses and the secret parts
of addresses are taken out in the browser, and again by the portal. The visitor
can switch it off per report; `diagnostics={false}` turns it off for the site.

Recording starts when the widget mounts. To catch errors from the very start of
the page, call `installFeedbackDiagnostics()` from `@placetostand/feedback/diagnostics`
as early as you can; the widget picks up what it kept.

## How it is styled

The widget renders in a shadow root with the same `@placetostand/ui` components
and tokens as the portal. `npm run build:css` compiles `src/styles.css` (Tailwind
plus the ui theme) into `src/generated/styles.ts`; `npm run lint` fails when it
is stale. The site's styles don't reach the widget and the widget's don't reach
the site.

The compiled CSS holds the classes of the exact `@placetostand/ui` version it
was built with, so the widget pins that version rather than a range: a newer
ui could use classes the widget's CSS doesn't have. Each ui release re-releases
the widget with the new version.
