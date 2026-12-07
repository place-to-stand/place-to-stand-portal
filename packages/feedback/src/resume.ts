/**
 * Whether this tab left a report half done with its screenshot bar up, so a
 * site that loads the widget on demand can load it straight away after a
 * page load and the bar comes back. Kept apart from the widget so checking
 * costs nothing.
 */

const KEY = 'placetostand-feedback-tucked:'

export function isFeedbackTucked(projectKey: string): boolean {
  try {
    return sessionStorage.getItem(KEY + projectKey) === '1'
  } catch {
    return false
  }
}

export function markFeedbackTucked(projectKey: string, tucked: boolean) {
  try {
    if (tucked) sessionStorage.setItem(KEY + projectKey, '1')
    else sessionStorage.removeItem(KEY + projectKey)
  } catch {
    // Storage refused: the widget loads when next opened instead.
  }
}
