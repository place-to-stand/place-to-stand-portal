import 'server-only'

import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { resolveAssigneeIds } from '@/lib/cli/queries/users'
import { loadSerializedTask, resolveProjectId } from '@/lib/cli/tasks'
import { BadRequestError } from '@/lib/errors/http'
import { MS_AGENT_DECISION_LIMIT } from '@/lib/managed-services/agent-finding-decision'
import { FINDING_TASKS_TOGETHER } from '@/lib/managed-services/finding-task-plan'
import {
  linkFindingsToTask,
  makeFindingTasks,
  type FindingTasksResult,
} from '@/lib/managed-services/make-finding-tasks'
import type { AppUser } from '@/lib/auth/session'

import { defineTool } from '../tool'

/**
 * Triage: tasks from managed-services findings, made as the connected user
 * through the portal's own Make tasks (same title, description, project and
 * skips), with each finding pointing at its task so it leaves To review.
 * Or, with taskId, points findings at a task that already exists.
 */

/** Each task's title and portal path, read back after the write. */
async function describe(user: AppUser, result: FindingTasksResult) {
  const tasks = await Promise.all(
    result.tasks.map(async t => {
      const task = await loadSerializedTask(user, t.id).catch(() => null)
      return {
        id: t.id,
        title: task?.title ?? null,
        path: task?.path ?? null,
        findings: t.findings,
      }
    })
  )
  return {
    tasks,
    claimed: result.tasks.flatMap(t => t.findings.map(f => f.number)),
    skipped: result.failed.map(f => ({
      findingId: f.id,
      number: f.number,
      reason: f.error,
    })),
  }
}

export function registerManagedFindingTaskTools(server: McpServer) {
  defineTool(server, {
    name: 'make_finding_tasks',
    title: 'Make tasks from managed-services findings',
    description: `Make an On deck task from managed-services findings (up to ${MS_AGENT_DECISION_LIMIT}), as the connected user, the same as the portal's Make tasks: titled from the findings, with each one's evidence and suggested fix in the description, and each finding linked to its task (which takes it out of To review). Use this, not create_task, for findings: create_task makes no link. together: 'all' (default) makes one task for them all, on project if given (it must be a project the findings are about) or else the one most of them are about; 'project' makes one per project. Findings that already have a live task, or whose project can't be told, are skipped and named with why. taskId instead links the findings to that existing live task and leaves the task as it is (e.g. one made with create_task); an archived task is refused. Returns the tasks made or used (id, title, portal path), the finding numbers claimed and the skipped ones.`,
    effect: 'write',
    input: {
      findingIds: z
        .array(z.uuid())
        .min(1)
        .max(MS_AGENT_DECISION_LIMIT)
        .describe('Finding UUIDs, from list_managed_findings.'),
      together: z
        .enum(FINDING_TASKS_TOGETHER as ['all', 'project'])
        .default('all')
        .describe(
          "'all': one task for every finding (default). 'project': one task per project."
        ),
      project: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          "together: 'all' only: the project slug or UUID for the task. Omitted: the project most of the findings are about."
        ),
      assignee: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          'Who gets the task(s): a staff email or user UUID. Omitted: nobody.'
        ),
      dueOn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.')
        .optional()
        .describe('Due date (YYYY-MM-DD). Omitted: none.'),
      taskId: z
        .uuid()
        .optional()
        .describe(
          'Link the findings to this existing live task instead of making one. Its title and description are left as they are.'
        ),
    },
    run: async (
      { findingIds, together, project, assignee, dueOn, taskId },
      { user }
    ) => {
      if (taskId) {
        if (project || assignee || dueOn || together !== 'all') {
          throw new BadRequestError(
            'With taskId, give only findingIds: the task keeps its project, assignee and due date.'
          )
        }
        return describe(
          user,
          await linkFindingsToTask(user, { ids: findingIds, taskId })
        )
      }
      if (project && together !== 'all') {
        throw new BadRequestError(
          "project is for together: 'all'; with 'project' each task goes on the project its findings are about."
        )
      }
      const [projectId, assigneeIds] = await Promise.all([
        project ? resolveProjectId(user, project) : null,
        assignee ? resolveAssigneeIds(user, [assignee]) : [],
      ])
      const result = await makeFindingTasks(
        user,
        {
          ids: findingIds,
          together,
          projectId,
          assigneeId: assigneeIds[0] ?? null,
          dueOn: dueOn ?? null,
          strictProject: true,
        },
        'MCP'
      )
      return describe(user, result)
    },
  })
}
