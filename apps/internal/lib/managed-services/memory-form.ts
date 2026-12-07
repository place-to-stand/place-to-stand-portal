import { z } from 'zod'

import type { MsMemoryDetail, MsMemoryKind } from './types'

/** The memory sheet's form, checked the same way in the sheet and on the server. */

export const MS_MEMORY_KIND_VALUES = ['DECISION', 'FACT', 'ANSWER'] as const

export const MS_MEMORY_KIND_LABELS: Record<MsMemoryKind, string> = {
  DECISION: 'Decision',
  FACT: 'Fact',
  ANSWER: 'Answer',
}

export const MS_MEMORY_BODY_MAX_LENGTH = 2000
export const MS_MEMORY_TITLE_MAX_LENGTH = 120

export const memoryFormSchema = z.object({
  contractId: z.uuid('Select a contract'),
  kind: z.enum(MS_MEMORY_KIND_VALUES),
  title: z
    .string()
    .trim()
    .min(1, 'Give the memory a title')
    .max(
      MS_MEMORY_TITLE_MAX_LENGTH,
      `A title must be ${MS_MEMORY_TITLE_MAX_LENGTH} characters or fewer.`
    ),
  body: z
    .string()
    .trim()
    .min(1, 'Write what the runner should know')
    .max(
      MS_MEMORY_BODY_MAX_LENGTH,
      `A memory must be ${MS_MEMORY_BODY_MAX_LENGTH} characters or fewer.`
    ),
  repo: z.string().trim(),
  path: z.string().trim().max(300, 'A path must be 300 characters or fewer.'),
  findingId: z.string(),
})

export type MemoryFormValues = z.infer<typeof memoryFormSchema>

export const MEMORY_FORM_FIELDS = [
  'contractId',
  'kind',
  'title',
  'body',
  'repo',
  'path',
  'findingId',
] as const satisfies readonly (keyof MemoryFormValues)[]

export const buildMemoryFormDefaults = (
  contractId: string | undefined,
  memory?: MsMemoryDetail | null
): MemoryFormValues =>
  memory
    ? {
        contractId: memory.contractId,
        kind: memory.kind,
        title: memory.title,
        body: memory.body,
        repo: memory.scope.repo ?? '',
        path: memory.scope.path ?? '',
        findingId: memory.finding?.id ?? '',
      }
    : {
        contractId: contractId ?? '',
        kind: 'DECISION',
        title: '',
        body: '',
        repo: '',
        path: '',
        findingId: '',
      }
