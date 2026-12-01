'use client'

import { createContext, useContext, type ReactNode } from 'react'

const PopupContainerContext = createContext<HTMLElement | null>(null)

/**
 * Where popups (tooltips, menus, popovers, selects, dialogs) render. By
 * default they go to the end of `document.body`; a widget drawn inside a
 * shadow root or a modal `<dialog>` names a node of its own, so its popups
 * stay inside it, styled and on top.
 */
export function PopupContainerProvider({
  container,
  children,
}: {
  container: HTMLElement | null
  children: ReactNode
}) {
  return (
    <PopupContainerContext.Provider value={container}>
      {children}
    </PopupContainerContext.Provider>
  )
}

/** The container popups should render into, or undefined for the body. */
export function usePopupContainer(): HTMLElement | undefined {
  return useContext(PopupContainerContext) ?? undefined
}
