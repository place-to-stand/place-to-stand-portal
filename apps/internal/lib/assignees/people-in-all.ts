import type { AssigneeOption } from './types'

/**
 * The people every list offers, in the first list's order: who can take a
 * task on every board group (or project) a bulk change covers.
 */
export function peopleInAll(lists: AssigneeOption[][]): AssigneeOption[] {
  const [first = [], ...rest] = lists
  return first.filter(person =>
    rest.every(list => list.some(other => other.id === person.id))
  )
}
