'use client'

import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'

import type { SheetEntityKey } from './entities'
import type { SheetWrapperProps } from './wrappers/types'

/** Each sheet wrapper's bundle. */
const LOADERS = {
  task: () => import('./wrappers/task-sheet-wrapper'),
  lead: () => import('./wrappers/lead-sheet-wrapper'),
  contact: () => import('./wrappers/contact-sheet-wrapper'),
  invoice: () => import('./wrappers/invoice-sheet-wrapper'),
  submission: () => import('./wrappers/submission-sheet-wrapper'),
  feedback: () => import('./wrappers/feedback-sheet-wrapper'),
  'hour-block': () => import('./wrappers/hour-block-sheet-wrapper'),
  project: () => import('./wrappers/project-sheet-wrapper'),
  company: () => import('./wrappers/company-sheet-wrapper'),
  finding: () => import('./wrappers/finding-sheet-wrapper'),
  run: () => import('./wrappers/run-sheet-wrapper'),
  memory: () => import('./wrappers/memory-sheet-wrapper'),
} satisfies Record<SheetEntityKey, () => Promise<unknown>>

/**
 * Entity → lazy self-sufficient sheet wrapper, rendered by the SheetHost for
 * params the current page doesn't claim. Wrappers (and their sheet bundles)
 * load when a foreign param is present, or ahead of it (`preloadSheetWrapper`).
 *
 * Adding a new deep-linkable entity is: a param in entities.ts, a payload +
 * resolver in init/, a wrapper, and a line in LOADERS and here.
 */
const WRAPPERS: Record<SheetEntityKey, ComponentType<SheetWrapperProps>> = {
  task: dynamic(() => LOADERS.task().then(module => module.TaskSheetWrapper), {
    ssr: false,
  }),
  lead: dynamic(() => LOADERS.lead().then(module => module.LeadSheetWrapper), {
    ssr: false,
  }),
  contact: dynamic(
    () => LOADERS.contact().then(module => module.ContactSheetWrapper),
    { ssr: false }
  ),
  invoice: dynamic(
    () => LOADERS.invoice().then(module => module.InvoiceSheetWrapper),
    { ssr: false }
  ),
  submission: dynamic(
    () => LOADERS.submission().then(module => module.SubmissionSheetWrapper),
    { ssr: false }
  ),
  feedback: dynamic(
    () => LOADERS.feedback().then(module => module.FeedbackSheetWrapper),
    { ssr: false }
  ),
  'hour-block': dynamic(
    () => LOADERS['hour-block']().then(module => module.HourBlockSheetWrapper),
    { ssr: false }
  ),
  project: dynamic(
    () => LOADERS.project().then(module => module.ProjectSheetWrapper),
    { ssr: false }
  ),
  company: dynamic(
    () => LOADERS.company().then(module => module.CompanySheetWrapper),
    { ssr: false }
  ),
  finding: dynamic(
    () => LOADERS.finding().then(module => module.FindingSheetWrapper),
    { ssr: false }
  ),
  run: dynamic(() => LOADERS.run().then(module => module.RunSheetWrapper), {
    ssr: false,
  }),
  memory: dynamic(
    () => LOADERS.memory().then(module => module.MemorySheetWrapper),
    { ssr: false }
  ),
}

export const getSheetWrapper = (
  entity: SheetEntityKey
): ComponentType<SheetWrapperProps> | null => WRAPPERS[entity] ?? null

/**
 * Starts loading an entity's sheet bundle, so the first open doesn't wait
 * on it (a pointer resting on a link to one). Loading twice is free.
 */
export const preloadSheetWrapper = (entity: SheetEntityKey) => {
  void LOADERS[entity]().catch(() => {})
}
