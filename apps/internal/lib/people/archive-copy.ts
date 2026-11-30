/**
 * What archiving a person with a sign-in does that Undo can't reverse, for
 * the confirm (`useArchiveConfirm`). Client-safe.
 */
export const ARCHIVE_SIGN_IN_EXTRA =
  'Their sign-in switches off and their connected accounts are disconnected. Restoring them doesn’t switch the sign-in back on.'

export const ARCHIVE_SIGN_INS_EXTRA =
  'Anyone among them who can sign in is switched off and disconnected, and restoring them doesn’t switch that back on.'
