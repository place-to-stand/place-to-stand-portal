import type { Mark } from './annotate'
import type { Shot } from './compose'
import type { FeedbackType } from './types'

/** Pictures one report may carry (the portal takes no more). */
export const MAX_SHOTS = 6

/** One picture in the report's list. */
export type ShotItem = {
  /** Stable for the life of the draft, for React and the editor. */
  key: number
  /** Taken by the widget, or pasted or dropped in. */
  source: 'screenshot' | 'upload'
  /**
   * The screenshot taken as the panel opened, untouched since. A draft
   * opened again later takes a fresh one in its place: the page has moved on.
   */
  auto: boolean
  shot: Shot
  marks: Mark[]
}

/** What a draft saved in the browser brings back after a reload. */
export type RestoredDraft = Pick<
  WidgetState,
  'type' | 'message' | 'email' | 'includeConsole' | 'shots' | 'startedAt'
> & { tucked: boolean }

export type WidgetState = {
  /**
   * `tucked`: the panel is put away while the visitor gets the page ready
   * for another screenshot; a small bar stays on screen to take it.
   */
  view: 'closed' | 'form' | 'editing' | 'tucked' | 'sent'
  type: FeedbackType
  message: string
  email: string
  website: string
  shots: ShotItem[]
  /** A screenshot being taken: `auto` for the one taken as the panel opens. */
  capture: { token: number; auto: boolean } | null
  /** The last screenshot couldn't be drawn from the page. */
  captureFailed: boolean
  /** The picture open in the editor. */
  editingKey: number | null
  nextKey: number
  includeConsole: boolean
  sending: boolean
  error: string | null
  sentId: string | null
  /** Bumped on each open, so a result from an earlier open is ignored. */
  token: number
  /**
   * When this report was begun (ms since 1970), kept across closes and page
   * loads, so a report finished later doesn't look sent in a hurry.
   */
  startedAt: number | null
}

export type WidgetAction =
  | { kind: 'open'; at?: number }
  /** Put away, keeping everything for next time. */
  | { kind: 'close' }
  /** Cancel: the draft is thrown away. */
  | { kind: 'discard' }
  | { kind: 'restore'; draft: RestoredDraft }
  | {
      kind: 'edit'
      patch: Partial<
        Pick<
          WidgetState,
          'type' | 'message' | 'email' | 'website' | 'includeConsole'
        >
      >
    }
  | { kind: 'tuck' }
  | { kind: 'untuck' }
  /** Take a screenshot now (from the bar, or by sharing the screen). */
  | { kind: 'take' }
  | { kind: 'captured'; token: number; shot: Shot | null }
  | { kind: 'addShots'; shots: Shot[]; source: ShotItem['source'] }
  | { kind: 'removeShot'; key: number }
  | { kind: 'markup'; key: number }
  | { kind: 'markupDone'; marks: Mark[] }
  | { kind: 'markupCancel' }
  | { kind: 'sending' }
  /** `token` is the open the report was sent from. */
  | { kind: 'sendFailed'; token: number; error: string }
  | { kind: 'sent'; token: number; id: string }

export const initialState: WidgetState = {
  view: 'closed',
  type: 'bug',
  message: '',
  email: '',
  website: '',
  shots: [],
  capture: null,
  captureFailed: false,
  editingKey: null,
  nextKey: 1,
  includeConsole: true,
  sending: false,
  error: null,
  sentId: null,
  token: 0,
  startedAt: null,
}

/** Nothing worth keeping or asking about: no words and no pictures of note. */
export const isBlankDraft = (state: Pick<WidgetState, 'message' | 'shots'>) =>
  state.message.trim() === '' && state.shots.every(item => item.auto)

const addItems = (
  state: WidgetState,
  shots: Shot[],
  source: ShotItem['source'],
  auto = false
): WidgetState => {
  const room = Math.max(0, MAX_SHOTS - state.shots.length)
  const added = shots.slice(0, room).map((shot, index) => ({
    key: state.nextKey + index,
    source,
    auto,
    shot,
    marks: [],
  }))
  return {
    ...state,
    shots: [...state.shots, ...added],
    nextKey: state.nextKey + added.length,
  }
}

/** Every change the widget goes through, in one place. */
export function reducer(state: WidgetState, action: WidgetAction): WidgetState {
  switch (action.kind) {
    case 'open': {
      if (state.view !== 'closed') return state
      const token = state.token + 1
      const fresh = state.sentId !== null
      // The automatic screenshot from an earlier open shows an old page.
      const shots = fresh ? [] : state.shots.filter(item => !item.auto)
      return {
        ...initialState,
        type: fresh ? initialState.type : state.type,
        message: fresh ? '' : state.message,
        email: state.email,
        includeConsole: state.includeConsole,
        shots,
        nextKey: state.nextKey,
        view: 'form',
        token,
        startedAt:
          !fresh &&
          state.startedAt !== null &&
          !isBlankDraft({ message: state.message, shots })
            ? state.startedAt
            : (action.at ?? null),
        // The first picture comes by itself, so a quick report is one click.
        capture: shots.length ? null : { token, auto: true },
      }
    }
    case 'close':
      return state.view === 'closed'
        ? state
        : {
            ...state,
            view: 'closed',
            sending: false,
            capture: null,
            editingKey: null,
          }
    case 'discard':
      return {
        ...initialState,
        email: state.email,
        token: state.token,
        nextKey: state.nextKey,
      }
    case 'restore':
      // Only into an untouched widget: never over what the visitor started.
      if (
        state.view !== 'closed' ||
        state.sentId !== null ||
        !isBlankDraft(state)
      ) {
        return state
      }
      return {
        ...state,
        type: action.draft.type,
        message: action.draft.message,
        email: action.draft.email || state.email,
        includeConsole: action.draft.includeConsole,
        startedAt: action.draft.startedAt,
        shots: action.draft.shots.slice(0, MAX_SHOTS),
        nextKey: Math.max(
          state.nextKey,
          ...action.draft.shots.map(s => s.key + 1)
        ),
        view: action.draft.tucked ? 'tucked' : 'closed',
        token: action.draft.tucked ? state.token + 1 : state.token,
      }
    case 'edit':
      return { ...state, ...action.patch, error: null }
    case 'tuck':
      return state.view === 'form' && !state.sending && !state.capture
        ? { ...state, view: 'tucked', error: null }
        : state
    case 'untuck':
      return state.view === 'tucked' && !state.capture
        ? { ...state, view: 'form' }
        : state
    case 'take':
      if (state.capture || state.shots.length >= MAX_SHOTS) return state
      if (state.view !== 'tucked' && state.view !== 'form') return state
      return {
        ...state,
        capture: { token: state.token, auto: false },
        captureFailed: false,
      }
    case 'captured': {
      if (state.capture?.token !== action.token) return state
      const view = state.view === 'tucked' ? 'form' : state.view
      if (!action.shot) {
        return { ...state, capture: null, captureFailed: true, view }
      }
      return {
        ...addItems(
          { ...state, capture: null, captureFailed: false, view },
          [action.shot],
          'screenshot',
          state.capture.auto
        ),
      }
    }
    case 'addShots':
      return { ...addItems(state, action.shots, action.source), error: null }
    case 'removeShot':
      return {
        ...state,
        shots: state.shots.filter(item => item.key !== action.key),
        error: null,
      }
    case 'markup':
      return state.view === 'form' &&
        state.shots.some(item => item.key === action.key)
        ? { ...state, view: 'editing', editingKey: action.key }
        : state
    case 'markupDone':
      return {
        ...state,
        view: 'form',
        editingKey: null,
        shots: state.shots.map(item =>
          item.key === state.editingKey
            ? { ...item, marks: action.marks, auto: false }
            : item
        ),
      }
    case 'markupCancel':
      return { ...state, view: 'form', editingKey: null }
    case 'sending':
      return { ...state, sending: true, error: null }
    case 'sendFailed':
      // Closed (or closed and opened again) while it went: nothing to show.
      if (state.view === 'closed' || state.token !== action.token) return state
      return { ...state, sending: false, error: action.error }
    case 'sent':
      // Opened again meanwhile: leave the new report alone.
      if (state.token !== action.token) return state
      return {
        ...state,
        // Closed while it went: it still arrived, so the draft is done
        // with, but the thanks would come out of nowhere.
        view: state.view === 'closed' ? 'closed' : 'sent',
        sending: false,
        sentId: action.id,
        message: '',
        shots: [],
        capture: null,
        editingKey: null,
      }
  }
}
