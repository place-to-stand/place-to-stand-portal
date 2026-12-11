'use client'

import { useEffect, useRef, useState } from 'react'

import { useToast } from '@/components/ui/use-toast'

import { subscribeSheetRecordSaved } from '../record-saved'
import { useSheetStackEntry } from '../stack-entry'
import { useSheetParams } from '../use-sheet-params'
import { NEW_SHEET_VALUE, type SheetEntityKey } from '../entities'
import type { SheetInitEntity, SheetInitPayloads } from '../init/payloads'

const cacheKey = (entity: string, value: string) => `${entity}:${value}`

/**
 * How long a warmed record may seed a sheet. Long enough to cover a hover
 * and a click; short enough that an edit made elsewhere meanwhile is not
 * the form's starting values. A create sheet's payload (`new`) holds no
 * record, only pick lists, so it seeds for the whole page-load.
 */
const SEED_MS = 30_000

/**
 * How recent a seed must be for the sheet to skip loading again on open:
 * the hover that warmed it, then the click. Older seeds draw the sheet at
 * once and the load corrects them.
 */
const SKIP_RELOAD_MS = 5_000

/**
 * Payloads already fetched this page-load, stamped with when their request
 * started. A warmed payload lets a sheet render on its first frame instead
 * of waiting a round-trip.
 */
const initCache = new Map<string, { data: unknown; at: number }>()

/** Loads in flight, so an open right after a warm waits on the same one. */
const inFlight = new Map<string, Promise<unknown>>()

/**
 * Bumped when a sheet lets go of its payload: a load that started before
 * then must not put the old record back.
 */
const generations = new Map<string, number>()

const payloadWithin = (entity: string, value: string, maxAge: number) => {
  const entry = initCache.get(cacheKey(entity, value))
  return entry && Date.now() - entry.at < maxAge ? entry.data : null
}

/** A payload young enough to draw the sheet's first frame. */
const seedPayload = (entity: string, value: string) =>
  payloadWithin(
    entity,
    value,
    value === NEW_SHEET_VALUE ? Number.POSITIVE_INFINITY : SEED_MS
  )

/** A payload young enough that the sheet need not load again. */
const recentPayload = (entity: string, value: string) =>
  payloadWithin(entity, value, SKIP_RELOAD_MS)

const retirePayload = (entity: string, value: string) => {
  const key = cacheKey(entity, value)
  initCache.delete(key)
  inFlight.delete(key)
  generations.set(key, (generations.get(key) ?? 0) + 1)
}

const requestSheetInit = async (entity: string, value: string) => {
  const key = cacheKey(entity, value)
  const generation = generations.get(key) ?? 0
  const startedAt = Date.now()
  const response = await fetch(
    `/api/sheets/init?entity=${entity}&id=${encodeURIComponent(value)}`
  )
  const result = (await response.json()) as
    | { ok: true; data: unknown }
    | { ok: false; error?: string }

  if (!result.ok) {
    throw new Error(result.error ?? 'Unable to load sheet data')
  }

  // Not over a sheet that let go meanwhile, nor over a load started later
  // (a reload after a save).
  const newer = (initCache.get(key)?.at ?? 0) > startedAt
  if ((generations.get(key) ?? 0) === generation && !newer) {
    initCache.set(key, { data: result.data, at: startedAt })
  }
  return result.data
}

const fetchSheetInit = (
  entity: string,
  value: string,
  { fresh = false }: { fresh?: boolean } = {}
) => {
  const key = cacheKey(entity, value)
  const pending = fresh ? undefined : inFlight.get(key)
  if (pending) {
    return pending
  }
  const request = requestSheetInit(entity, value).finally(() => {
    if (inFlight.get(key) === request) {
      inFlight.delete(key)
    }
  })
  inFlight.set(key, request)
  return request
}

/**
 * Warms the cache for a sheet the user is likely to open next (a pointer on
 * its link), so the sheet can render at once rather than after a
 * round-trip. Failures are ignored: the real open asks again and reports
 * the error then.
 */
export function prefetchSheetInit(entity: SheetInitEntity, value: string) {
  const key = cacheKey(entity, value)
  const warm =
    value === NEW_SHEET_VALUE
      ? seedPayload(entity, value)
      : recentPayload(entity, value)
  if (inFlight.has(key) || warm) {
    return
  }
  void fetchSheetInit(entity, value).catch(() => {})
}

/**
 * Fetches `/api/sheets/init` for a host-rendered sheet wrapper. While
 * loading, callers render nothing so the sheet animates in exactly once, with real data. A failed load surfaces a
 * toast and closes the sheet's param so the URL doesn't point at a sheet
 * that can't render.
 */
export function useSheetInit<E extends SheetInitEntity & SheetEntityKey>(
  entity: E,
  value: string
) {
  const { close } = useSheetParams()
  // The sheet's own param, by stack id: a duplicate loads its source
  // (`value`), but its param is `copy-<id>`. Null once it's closing.
  const ownId = useSheetStackEntry()?.id ?? null
  const { toast } = useToast()
  // Seed from the cache so a warmed sheet renders on its first frame.
  const [seed] = useState(() => ({
    value,
    data: seedPayload(entity, value) as SheetInitPayloads[E] | null,
  }))
  const [data, setData] = useState<SheetInitPayloads[E] | null>(seed.data)
  // The latest requested value — guards against out-of-order responses when
  // the param changes while a fetch is in flight.
  const requestedValueRef = useRef(value)
  // Held in a ref so the fetch effect depends only on the entity + value:
  // `close` and `toast` change identity on every URL change, which would
  // otherwise refetch (and blank out) an already-open sheet whenever another
  // sheet opens above it.
  const handlersRef = useRef({ close, toast, ownId })

  useEffect(() => {
    handlersRef.current = { close, toast, ownId }
  }, [close, toast, ownId])

  // Retire the payload, and any load of it still in flight, once this sheet
  // leaves the DOM (or swaps value, e.g. create→edit). The sheet is where
  // the record gets edited, so a payload cached before a session of edits
  // must not seed the next open with pre-edit values.
  useEffect(
    () => () => {
      retirePayload(entity, value)
    },
    [entity, value]
  )

  useEffect(() => {
    let cancelled = false
    requestedValueRef.current = value
    // A warm payload drew the sheet on its first frame, and the hover that
    // loaded it was just now: loading again would only cost a request.
    if (seed.data && seed.value === value && recentPayload(entity, value)) {
      return
    }
    // Deliberately keeps the previous payload while refetching: on
    // create-save the param swaps `new` for the created id, and blanking
    // here would unmount the open sheet mid-flow. The sheet keeps its
    // current contents until the fresh record lands.

    const load = async () => {
      try {
        const payload = (await fetchSheetInit(
          entity,
          value
        )) as SheetInitPayloads[E]

        if (cancelled || requestedValueRef.current !== value) {
          return
        }

        setData(payload)
      } catch (error) {
        if (cancelled || requestedValueRef.current !== value) {
          return
        }

        console.error(`[sheets] failed to load ${entity} sheet`, error)
        handlersRef.current.toast({
          variant: 'destructive',
          // Name the entity, splitting any camelCase key into words.
          title: `Unable to open the linked ${entity
            .replace(/([A-Z])/g, ' $1')
            .toLowerCase()}`,
          description:
            'It may have been deleted, or something went wrong loading it.',
        })
        // A sheet already closing has no param left to drop.
        if (handlersRef.current.ownId) {
          handlersRef.current.close(entity, handlersRef.current.ownId)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [entity, seed, value])

  // A save that keeps the sheet open: reload the record so the sheet shows
  // what the server now holds (its title, derived fields, version).
  useEffect(
    () =>
      subscribeSheetRecordSaved(saved => {
        if (saved.entity !== entity || saved.id !== value) {
          return
        }
        return (
          fetchSheetInit(entity, value, { fresh: true })
            .then(payload => {
              if (requestedValueRef.current === value) {
                setData(payload as SheetInitPayloads[E])
              }
            })
            // The sheet keeps what it has; the next open loads fresh.
            .catch(() => {})
        )
      }),
    [entity, value]
  )

  return data
}
