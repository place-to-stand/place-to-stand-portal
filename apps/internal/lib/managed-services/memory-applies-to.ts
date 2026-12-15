import type { MsMemory } from './types'

/** How a memory names the finding it's about: "Finding 14". */
export const memoryFindingName = (number: number) => `Finding ${number}`

/** A memory's repo and path, in one line ("" when it has neither). */
export const memoryScopeLine = (scope: MsMemory['scope']) =>
  [scope.repo, scope.path].filter(Boolean).join(' · ')

/**
 * What a memory applies to, in one line, for sorting and search, in the
 * order the list shows it: its finding ("Finding 14 Title"), repo and path.
 * "" when it applies to everything.
 */
export const memoryAppliesTo = (m: Pick<MsMemory, 'scope' | 'finding'>) =>
  [
    m.finding
      ? `${memoryFindingName(m.finding.number)} ${m.finding.title}`
      : '',
    memoryScopeLine(m.scope),
  ]
    .filter(Boolean)
    .join(' · ')
