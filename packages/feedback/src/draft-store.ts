import type { Mark } from './annotate'
import type { Shot } from './compose'
import type { RestoredDraft, ShotItem } from './state'
import type { FeedbackType } from './types'

/**
 * A report in progress, kept in the browser until it is sent or cancelled,
 * so a flow across full page loads (cart, then checkout) isn't lost. One
 * draft per project and browser tab; anything a day old is thrown away.
 * Kept in IndexedDB (pictures are too big for sessionStorage). Every call
 * fails quietly: a browser that won't store simply forgets on reload.
 */

const DB_NAME = 'placetostand-feedback'
const STORE = 'drafts'
const TAB_KEY = 'placetostand-feedback-tab'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

type StoredShot = {
  key: number
  source: ShotItem['source']
  auto: boolean
  unit: number
  marks: Mark[]
  image: Blob
}

type StoredDraft = {
  id: string
  savedAt: number
  startedAt: number | null
  type: FeedbackType
  message: string
  email: string
  includeConsole: boolean
  tucked: boolean
  shots: StoredShot[]
}

/** This tab's own id, so two tabs keep two drafts. */
function tabId(): string {
  try {
    let id = sessionStorage.getItem(TAB_KEY)
    if (!id) {
      // randomUUID needs https; a plain-http page still gets its own id.
      id =
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      sessionStorage.setItem(TAB_KEY, id)
    }
    return id
  } catch {
    return 'tab'
  }
}

/** One draft per project, sender and tab: someone else signing in on the same tab doesn't get it. */
const draftId = (projectKey: string, owner: string) =>
  `${projectKey}:${owner}:${tabId()}`

/**
 * Bumped by each clear, so a save still encoding its pictures when the
 * report is sent or cancelled doesn't write it back afterwards.
 */
const generations = new Map<string, number>()
const generationOf = (id: string) => generations.get(id) ?? 0

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await openDb()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () =>
        resolve(request ? request.result : undefined)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

/** Encoded once per picture: saving again after a keystroke reuses it. */
const encoded = new WeakMap<HTMLCanvasElement, Promise<Blob | null>>()
const imageOf = (canvas: HTMLCanvasElement) => {
  let blob = encoded.get(canvas)
  if (!blob) {
    blob = new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    encoded.set(canvas, blob)
  }
  return blob
}

export type DraftToSave = Omit<RestoredDraft, 'shots'> & {
  shots: readonly ShotItem[]
}

export async function saveDraft(
  projectKey: string,
  owner: string,
  draft: DraftToSave
): Promise<void> {
  const id = draftId(projectKey, owner)
  const generation = generationOf(id)
  try {
    const shots: StoredShot[] = []
    for (const item of draft.shots) {
      const image = await imageOf(item.shot.canvas)
      if (!image) continue
      shots.push({
        key: item.key,
        source: item.source,
        auto: item.auto,
        unit: item.shot.unit,
        marks: item.marks,
        image,
      })
    }
    const stored: StoredDraft = {
      id,
      startedAt: draft.startedAt,
      savedAt: Date.now(),
      type: draft.type,
      message: draft.message,
      email: draft.email,
      includeConsole: draft.includeConsole,
      tucked: draft.tucked,
      shots,
    }
    if (generationOf(id) !== generation) return
    await withStore('readwrite', store => {
      store.put(stored)
    })
  } catch {
    // Private windows and full disks: the draft just isn't kept.
  }
}

export async function clearDraft(
  projectKey: string,
  owner: string
): Promise<void> {
  const id = draftId(projectKey, owner)
  generations.set(id, generationOf(id) + 1)
  try {
    await withStore('readwrite', store => {
      store.delete(id)
    })
  } catch {
    // Nothing to clear, or nowhere to clear it from.
  }
}

async function shotFromBlob(blob: Blob, unit: number): Promise<Shot | null> {
  try {
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    bitmap.close()
    encoded.set(canvas, Promise.resolve(blob))
    return { canvas, unit }
  } catch {
    return null
  }
}

/** Drafts left by tabs that were closed, once a day has passed. */
async function sweepOldDrafts(): Promise<void> {
  const cutoff = Date.now() - MAX_AGE_MS
  await withStore('readwrite', store => {
    const request = store.openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      if ((cursor.value as StoredDraft).savedAt < cutoff) cursor.delete()
      cursor.continue()
    }
  })
}

/** This tab's draft for the project, if one was saved in the last day. */
export async function loadDraft(
  projectKey: string,
  owner: string
): Promise<RestoredDraft | null> {
  try {
    await sweepOldDrafts()
    const stored = await withStore<StoredDraft | undefined>('readonly', store =>
      store.get(draftId(projectKey, owner))
    )
    if (!stored) return null
    const shots: ShotItem[] = []
    for (const saved of stored.shots) {
      const shot = await shotFromBlob(saved.image, saved.unit)
      if (shot) {
        shots.push({
          key: saved.key,
          source: saved.source,
          auto: saved.auto,
          shot,
          marks: saved.marks,
        })
      }
    }
    return {
      type: stored.type,
      message: stored.message,
      email: stored.email,
      includeConsole: stored.includeConsole,
      tucked: stored.tucked,
      startedAt: stored.startedAt ?? null,
      shots,
    }
  } catch {
    return null
  }
}
