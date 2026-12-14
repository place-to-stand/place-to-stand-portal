/**
 * A readable name for a finding from its key alone, for when no title is at
 * hand (a follow-up on a lead the run didn't keep). Keys end in what they
 * are about: `scan:<repo>:<rule>:<file>` names a file, while a grouped lead
 * (`scan:<repo>:<rule>:*`, one per repo and rule, its files listed apart)
 * ends in `*`, so it is named by its rule, with its file count when known.
 */
export function msKeyLabel(key: string, fileCount?: number): string {
  const parts = key.split(':')
  const last = parts.at(-1) ?? ''
  if (last !== '*') return last || key
  const rule = parts.length > 2 ? parts.at(-2) : undefined
  if (!rule) return key
  return fileCount
    ? `${rule} (${fileCount} ${fileCount === 1 ? 'file' : 'files'})`
    : rule
}
