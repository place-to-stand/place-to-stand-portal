---
'@placetostand/ui': minor
---

Popups can render into a container you choose: wrap a part of the page in `PopupContainerProvider` (from `@placetostand/ui/popup-container`) and its tooltips, menus, popovers, selects and dialogs render there instead of at the end of `document.body`. Useful for a widget drawn in a shadow root or a modal `<dialog>`.
