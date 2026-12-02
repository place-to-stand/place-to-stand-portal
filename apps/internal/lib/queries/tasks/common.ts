import { tasks } from '@/lib/db/schema'

// `accepted_at` is retired: nothing reads it, and a later migration drops it.
export type SelectTask = Omit<typeof tasks.$inferSelect, 'acceptedAt'>

export const taskFields = {
  id: tasks.id,
  projectId: tasks.projectId,
  leadId: tasks.leadId,
  title: tasks.title,
  description: tasks.description,
  status: tasks.status,
  dueOn: tasks.dueOn,
  createdBy: tasks.createdBy,
  updatedBy: tasks.updatedBy,
  createdAt: tasks.createdAt,
  updatedAt: tasks.updatedAt,
  deletedAt: tasks.deletedAt,
  completedAt: tasks.completedAt,
  rank: tasks.rank,
  githubIssueNumber: tasks.githubIssueNumber,
  githubIssueUrl: tasks.githubIssueUrl,
  workerStatus: tasks.workerStatus,
} as const
