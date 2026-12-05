# @placetostand/feedback

## 0.1.0

### Minor Changes

- 9211a09: First release: a feedback widget for websites. Visitors send a bug, request or question with a marked-up screenshot (and, for bugs, the page's recent console errors) to a project in the portal. The panel's title names whoever receives it with `recipient`, and reads "Send feedback" without it.

### Patch Changes

- 053be72: A wider panel (480px) with a taller message box and the screenshot shown full width, so it can be read without opening it. Bare areas of a page's screenshot take the page's background instead of black.
- 359ea7c: The thank-you after sending shows in the panel itself, with a Close button, instead of a note in the corner that closed on its own.
- 41b3783: `SegmentedControl` options take an optional `tooltip`, shown above the option on hover or focus to say what choosing it does. The feedback widget's bundled styles include it.
- Updated dependencies [2c22f61]
- Updated dependencies [04f665f]
- Updated dependencies [780f1e0]
- Updated dependencies [41b3783]
- Updated dependencies [780f1e0]
  - @placetostand/ui@0.2.0
