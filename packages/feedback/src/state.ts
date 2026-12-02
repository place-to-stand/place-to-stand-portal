import type { Mark } from './annotate'
import type { Shot } from './compose'
import type { FeedbackType } from './types'

/** The screenshot attachment: being taken, taken, or not to be had. */
type ShotState =
  | { status: 'capturing'; token: number }
  | { status: 'ready'; shot: Shot }
  | { status: 'failed' }

export type WidgetState = {
  view: 'closed' | 'form' | 'editing' | 'sent'
  type: FeedbackType
  message: string
  email: string
  website: string
  shot: ShotState
  includeShot: boolean
  /** The visitor set the screenshot switch, so a type change leaves it. */
  shotTouched: boolean
  includeConsole: boolean
  marks: Mark[]
  sending: boolean
  error: string | null
  sentId: string | null
  /** Bumped on each open, so a capture from an earlier open is ignored. */
  token: number
}

export type WidgetAction =
  | { kind: 'open' }
  | { kind: 'close' }
  | {
      kind: 'edit'
      patch: Partial<
        Pick<
          WidgetState,
          | 'type'
          | 'message'
          | 'email'
          | 'website'
          | 'includeShot'
          | 'includeConsole'
        >
      >
    }
  | { kind: 'captured'; token: number; shot: Shot | null }
  | { kind: 'retaking' }
  | { kind: 'markup' }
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
  shot: { status: 'failed' },
  includeShot: true,
  shotTouched: false,
  includeConsole: true,
  marks: [],
  sending: false,
  error: null,
  sentId: null,
  token: 0,
}

/** Every change the widget goes through, in one place. */
export function reducer(state: WidgetState, action: WidgetAction): WidgetState {
  switch (action.kind) {
    case 'open': {
      if (state.view !== 'closed') return state
      const token = state.token + 1
      const type = state.sentId ? initialState.type : state.type
      return {
        ...initialState,
        // A message typed and closed without sending comes back.
        type,
        // A picture helps a bug most; requests and questions start without.
        includeShot: type === 'bug',
        message: state.sentId ? '' : state.message,
        email: state.email,
        view: 'form',
        token,
        shot: { status: 'capturing', token },
      }
    }
    case 'close':
      return state.view === 'closed'
        ? state
        : { ...state, view: 'closed', sending: false }
    case 'edit': {
      const next = { ...state, ...action.patch, error: null }
      if (action.patch.includeShot !== undefined) next.shotTouched = true
      else if (action.patch.type && !state.shotTouched) {
        next.includeShot = action.patch.type === 'bug'
      }
      return next
    }
    case 'captured':
      if (
        state.shot.status !== 'capturing' ||
        state.shot.token !== action.token
      ) {
        return state
      }
      return {
        ...state,
        shot: action.shot
          ? { status: 'ready', shot: action.shot }
          : { status: 'failed' },
        marks: [],
      }
    case 'retaking':
      return { ...state, shot: { status: 'capturing', token: state.token } }
    case 'markup':
      return state.shot.status === 'ready'
        ? { ...state, view: 'editing' }
        : state
    case 'markupDone':
      return {
        ...state,
        view: 'form',
        marks: action.marks,
        includeShot: true,
        shotTouched: true,
      }
    case 'markupCancel':
      return { ...state, view: 'form' }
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
        // Closed while it went: it still arrived, so the message is done
        // with, but the thanks would come out of nowhere.
        view: state.view === 'closed' ? 'closed' : 'sent',
        sending: false,
        sentId: action.id,
        message: '',
        marks: [],
        shot: { status: 'failed' },
      }
  }
}
