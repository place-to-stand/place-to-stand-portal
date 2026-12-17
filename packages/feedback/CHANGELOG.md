# @placetostand/feedback

## 0.1.0

### Minor Changes

- 9211a09: First release: a feedback widget for websites. Visitors send a bug, request or question with a marked-up screenshot (and, for bugs, the page's recent console errors) to a project in the portal. The panel's title names whoever receives it with `recipient`, and reads "Send feedback" without it.
- d95c1b3: The panel floats above the page without dimming it, so the page stays usable while a report is written, and it can be dragged by its header. Clicking the page no longer closes it. It shows at once on opening; the screenshot follows, copying only what's on screen, so long pages no longer hold the panel up.

  A screenshot of a scrolled page now shows what's on screen, sheets and fixed headers included, instead of the wrong part of the page or a blank. On sites whose own dialogs trap focus, the panel opens modally so it can still be typed in.

- 218a5e0: Several pictures per report: Add screenshot puts the panel away behind a small bar so the visitor can get the page ready and take the next one, and images can be pasted or dropped in. Each can be marked up or removed, up to six. A report in progress is kept in the tab until it is sent or cancelled, across full page loads. New `@placetostand/feedback/resume` export. The panel's screenshot switch is gone.

### Patch Changes

- 053be72: A wider panel (480px) with a taller message box and the screenshot shown full width, so it can be read without opening it. Bare areas of a page's screenshot take the page's background instead of black.
- 534f8e5: Opening the panel no longer freezes the page: the screenshot is copied in short slices between frames, so the panel slides in smoothly while it is taken. The markup editor opens smoothly the first time too.

  Removing a screenshot or image now asks first, since it can't be brought back. Dragging files over the panel shows a drop zone across the whole panel; files that aren't images are refused with a message instead of opening in the browser tab.

- 359ea7c: The thank-you after sending shows in the panel itself, with a Close button, instead of a note in the corner that closed on its own.
- 0e51461: Require lucide-react 1.84 or newer.
- 41b3783: `SegmentedControl` options take an optional `tooltip`, shown above the option on hover or focus to say what choosing it does. The feedback widget's bundled styles include it.
- Updated dependencies [3f117bd]
- Updated dependencies [2c22f61]
- Updated dependencies [04f665f]
- Updated dependencies [0e51461]
- Updated dependencies [780f1e0]
- Updated dependencies [41b3783]
- Updated dependencies [780f1e0]
  - @placetostand/ui@0.2.0
