'use client'

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

import { PageShell } from '@/components/layout/page-shell'
import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { PagePanel } from '@/components/layout/page-panel'
import { BOARD_PANEL_CLASS } from '@/components/board/board-column'
import { FilterBar } from '@/components/table-toolbar/filter-bar'
import { SearchInput } from '@/components/table-toolbar/search-input'
import { useListParams } from '@/hooks/use-list-params'
import { matchesSearch } from '@/lib/search/text-match'
import { crumbsForNav } from '@/lib/navigation/breadcrumbs'
import { Button } from '@placetostand/ui/button'
import type { AppUser } from '@/lib/auth/session'
import type {
  DbUser,
  ProjectTypeValue,
  ProjectWithRelations,
  TaskWithRelations,
} from '@/lib/types'
import { createRenderAssignees } from '@/lib/projects/board/board-selectors'
import { ProjectsBoardEmpty } from '@/app/(dashboard)/projects/_components/projects-board-empty'
import { TaskSheet } from '@/app/(dashboard)/projects/task-sheet'
import { useMyTasksReorderMutation } from '@/lib/projects/tasks/use-my-tasks-data'
import type { MyTaskStatus } from '@/lib/projects/tasks/my-tasks-constants'
import { NEW_SHEET_VALUE } from '@/lib/sheets/entities'
import {
  DONE_WINDOW_WEEKS,
  MAX_DONE_WEEKS,
} from '@/lib/projects/tasks/done-window'
import { useSheetParamSelection } from '@/lib/sheets/use-sheet-params'

import { MyTasksBoard } from './my-tasks-board'
import type { MyTasksBoardReorderUpdate, TaskLookup } from './my-tasks-board'
import { MyTasksCalendar } from './my-tasks-calendar'
import { PersonSelector } from './person-selector'
import { ClientSelector, type ClientSelectorOption } from './client-selector'
import {
  filterEntriesToScope,
  useOptimisticBoardScope,
} from './use-optimistic-board-scope'
import { HIDE_PARAM } from '@/lib/my-tasks/project-scope'
import { Plus } from 'lucide-react'
import { projectTasksHref } from '@/lib/sheets/hrefs'
import { PageSheetEntry } from '@/lib/sheets/page-sheet-entry'
import { setFirstSheetParam } from '@/lib/sheets/stack'
import { ToolbarActionLabel } from '@/components/layout/toolbar-action'

export type MyTasksInitialEntry = {
  taskId: string
  /** Null for a lead task. */
  projectId: string | null
  sortOrder: number | null
}

export type MyTasksView = 'board' | 'calendar'

type MyTasksPageProps = {
  user: AppUser
  admins: DbUser[]
  projects: ProjectWithRelations[]
  /** Assigned tasks on a lead: they have no project to carry them. */
  leadTasks: TaskWithRelations[]
  projectSelectionProjects: ProjectWithRelations[]
  initialEntries: MyTasksInitialEntry[]
  view: MyTasksView
  /** An admin id, or `'all'` for the everyone view. */
  selectedAssigneeId: string
  /** A client id, or `'all'` when unscoped. */
  selectedClientId: string
  /** Project types withheld from the board (`?hide=`); empty = show all. */
  hiddenProjectTypes: ProjectTypeValue[]
  clients: ClientSelectorOption[]
  /** Server-rendered instant the board's Done window measures back from. */
  now: string
  /** Assigned DONE tasks completed before the first window. */
  initialOlderDoneCount: number
}

export function MyTasksPage({
  user,
  admins,
  projects,
  leadTasks,
  projectSelectionProjects,
  initialEntries,
  view,
  selectedAssigneeId,
  selectedClientId,
  hiddenProjectTypes,
  clients,
  now,
  initialOlderDoneCount,
}: MyTasksPageProps) {
  const router = useRouter()
  const { isAdmin } = useViewerAccess()
  const reorderMutation = useMyTasksReorderMutation()
  // Sheet selection goes through the shared hook like every other entity
  // sheet: the URL stays the source of truth, mirrored in local state so open
  // and close land immediately instead of waiting on the route transition.
  // `selectedValue` is the raw `?task=` value — the server prop is
  // uuid-guarded, so `new` only shows up here.
  const {
    selectedValue: taskParam,
    selectedId: selectedTaskId,
    isCreating: isCreatingTask,
    isOpen: isSheetOpen,
    select: selectTask,
    openCreate: openCreateTask,
    clear: clearTask,
  } = useSheetParamSelection('task')
  const [createTaskContext, setCreateTaskContext] = useState<{
    status: MyTaskStatus
    assigneeId: string
    projectId: string | null
  } | null>(null)
  const [, startRefresh] = useTransition()
  const boardScrollStorageKey = useMemo(
    () => `my-tasks-board:${user.id}`,
    [user.id]
  )
  const calendarScrollStorageKey = useMemo(
    () => `my-tasks-calendar:${user.id}`,
    [user.id]
  )

  // Done-window paging state. The board opens on one window and fetches
  // older slices on demand, so the first paint never carries the whole
  // completed archive.
  const [doneWeeks, setDoneWeeks] = useState(DONE_WINDOW_WEEKS)
  const [olderDoneCount, setOlderDoneCount] = useState(initialOlderDoneCount)
  const [olderEntries, setOlderEntries] = useState<MyTasksInitialEntry[]>([])
  const [olderProjects, setOlderProjects] = useState<ProjectWithRelations[]>([])
  const [olderLeadTasks, setOlderLeadTasks] = useState<TaskWithRelations[]>([])
  const [isLoadingOlderDone, setIsLoadingOlderDone] = useState(false)
  const [doneWindowError, setDoneWindowError] = useState<string | null>(null)
  // Pinned at mount. `now` changes on every server render, and stepping the
  // window against a moving anchor would leave slivers of time between one
  // slice's start and the next slice's end.
  const [windowAnchor] = useState(now)

  // Each load hydrates only the tasks it shows, so a wider window can add
  // tasks to a project the server already sent: merge tasks per project
  // rather than keeping whichever copy arrived first.
  const allProjects = useMemo(
    () => mergeProjectTasks(projects, olderProjects),
    [projects, olderProjects]
  )

  const taskLookup = useMemo(
    () => buildTaskLookup(allProjects, [...leadTasks, ...olderLeadTasks]),
    [allProjects, leadTasks, olderLeadTasks]
  )
  // Deliberately keyed off the server's projects, not `allProjects`: this only
  // filters the server's own entries, and rebuilding it every time a slice
  // lands would reset `entries` and discard in-flight reorder state.
  const serverTaskLookup = useMemo(
    () => buildTaskLookup(projects, leadTasks),
    [projects, leadTasks]
  )
  const sanitizedEntries = useMemo(
    () => initialEntries.filter(entry => serverTaskLookup.has(entry.taskId)),
    [initialEntries, serverTaskLookup]
  )

  const [entries, setEntries] =
    useState<MyTasksInitialEntry[]>(sanitizedEntries)

  // Reset local copies when their inputs change, using the
  // adjust-state-during-render pattern instead of resync effects.
  const [prevSanitizedEntries, setPrevSanitizedEntries] =
    useState(sanitizedEntries)
  if (prevSanitizedEntries !== sanitizedEntries) {
    setPrevSanitizedEntries(sanitizedEntries)
    setEntries(sanitizedEntries)
  }

  // Switching whose board you're viewing — or which projects it scopes to —
  // is a different Done history; carrying the previous scope's loaded slices
  // over would keep showing tasks the new scope excludes.
  const scopeKey = [
    selectedAssigneeId,
    selectedClientId,
    hiddenProjectTypes.join(','),
  ].join('|')
  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey)
  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey)
    setDoneWeeks(DONE_WINDOW_WEEKS)
    setOlderDoneCount(initialOlderDoneCount)
    setOlderEntries([])
    setOlderProjects([])
    setDoneWindowError(null)
  }

  // Slices append below the server's entries; dedupe by task id so a task that
  // drifts into the initial window between loads can't render twice.
  const boardEntries = useMemo(() => {
    if (!olderEntries.length) {
      return entries
    }

    const seen = new Set(entries.map(entry => entry.taskId))
    return [
      ...entries,
      ...olderEntries.filter(
        entry => !seen.has(entry.taskId) && taskLookup.has(entry.taskId)
      ),
    ]
  }, [entries, olderEntries, taskLookup])

  const handleLoadOlderDone = useCallback(async () => {
    if (isLoadingOlderDone) {
      return
    }

    const toWeeks = Math.min(doneWeeks + DONE_WINDOW_WEEKS, MAX_DONE_WEEKS)

    if (toWeeks <= doneWeeks) {
      return
    }

    setIsLoadingOlderDone(true)
    setDoneWindowError(null)

    try {
      const response = await fetch('/api/my-tasks/done-window', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // 'all' is a UI sentinel; the API takes it verbatim and widens
          // to every assignee. The client scope rides along so the wider
          // window matches what the board is showing.
          assigneeId: selectedAssigneeId,
          companyId: selectedClientId === 'all' ? null : selectedClientId,
          hiddenProjectTypes,
          fromWeeks: doneWeeks,
          toWeeks,
          now: windowAnchor,
        }),
        cache: 'no-store',
      })

      const payload = (await response.json()) as {
        ok: boolean
        data?: {
          entries: MyTasksInitialEntry[]
          projects: ProjectWithRelations[]
          leadTasks: TaskWithRelations[]
          olderDoneCount: number
        }
        error?: string
      }

      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? 'Request failed')
      }

      const data = payload.data

      setOlderProjects(current => mergeProjectTasks(current, data.projects))
      setOlderLeadTasks(current => {
        const seen = new Set(current.map(task => task.id))
        return [
          ...current,
          ...data.leadTasks.filter(task => !seen.has(task.id)),
        ]
      })
      setOlderEntries(current => {
        const seen = new Set(current.map(entry => entry.taskId))
        return [
          ...current,
          ...data.entries.filter(entry => !seen.has(entry.taskId)),
        ]
      })
      setOlderDoneCount(data.olderDoneCount)
      setDoneWeeks(toWeeks)
    } catch (error) {
      console.error('Failed to load older done tasks', error)
      setDoneWindowError('Unable to load older tasks. Please try again.')
    } finally {
      setIsLoadingOlderDone(false)
    }
  }, [
    doneWeeks,
    hiddenProjectTypes,
    isLoadingOlderDone,
    selectedAssigneeId,
    selectedClientId,
    windowAnchor,
  ])

  // The client selector updates this on click; the server props only catch
  // up when the navigation lands. Narrowing applies right away because every
  // loaded task knows its project. Widening still waits on the server, since
  // those tasks were never loaded.
  const {
    scope: boardScope,
    applyScope: applyBoardScope,
    isPending: isScopePending,
  } = useOptimisticBoardScope(selectedClientId, hiddenProjectTypes)
  const visibleBoardEntries = useMemo(
    () => filterEntriesToScope(boardEntries, taskLookup, boardScope),
    [boardEntries, taskLookup, boardScope]
  )
  const visibleEntries = useMemo(
    () => filterEntriesToScope(entries, taskLookup, boardScope),
    [entries, taskLookup, boardScope]
  )

  // Search narrows what's loaded, in the browser, so typing never reloads
  // the page. Hidden board cards stay in the drag's working set.
  const searchParams = useSearchParams()
  const search = searchParams.get('q')?.trim() || undefined
  const hiddenTaskIds = useMemo(() => {
    const hidden = new Set<string>()
    if (!search) return hidden
    taskLookup.forEach(({ task, project }, taskId) => {
      const fields = [
        task.title,
        task.lead?.name,
        project?.name,
        project ? resolveClientLabel(project) : null,
      ]
      if (!matchesSearch(fields, search)) hidden.add(taskId)
    })
    return hidden
  }, [search, taskLookup])
  const searchedEntries = useMemo(
    () =>
      hiddenTaskIds.size
        ? visibleEntries.filter(entry => !hiddenTaskIds.has(entry.taskId))
        : visibleEntries,
    [hiddenTaskIds, visibleEntries]
  )

  // Drop the create seed defaults once the create sheet's param is gone.
  const [prevTaskParam, setPrevTaskParam] = useState(taskParam)
  if (prevTaskParam !== taskParam) {
    setPrevTaskParam(taskParam)
    if (taskParam !== NEW_SHEET_VALUE) {
      setCreateTaskContext(null)
    }
  }

  const memberDirectory = useMemo(
    () => buildMemberDirectory(allProjects, admins),
    [allProjects, admins]
  )
  const renderAssignees = useMemo(
    () => createRenderAssignees(memberDirectory),
    [memberDirectory]
  )

  const taskContexts = useMemo(
    () => buildTaskContextLookup(taskLookup),
    [taskLookup]
  )

  const handleDueDateChange = useCallback(
    (taskId: string, dueOn: string | null) => {
      const lookup = taskLookup.get(taskId)

      if (!lookup) {
        return
      }

      lookup.task.due_on = dueOn
      setEntries(current => [...current])
    },
    [taskLookup]
  )

  const handleCalendarRefresh = useCallback(() => {
    startRefresh(() => {
      router.refresh()
    })
  }, [router, startRefresh])

  const getTaskCardOptions = useCallback(
    (task: TaskWithRelations) => ({
      context: taskContexts.get(task.id),
    }),
    [taskContexts]
  )

  // Resolve from the local selection, which follows the URL. Sheet writes
  // skip the server, so the board finds the task in what it already holds.
  // A cold-loaded link to a task outside the board works because the server
  // hydrates that task's project too.
  const resolvedTaskId = selectedTaskId
  const activeTaskMeta = resolvedTaskId
    ? (taskLookup.get(resolvedTaskId) ?? null)
    : null
  const editingTaskMeta = isCreatingTask ? null : activeTaskMeta
  const shouldKeepTaskSheetMounted = Boolean(
    editingTaskMeta || createTaskContext || isSheetOpen
  )
  const [shouldRenderTaskSheet, setShouldRenderTaskSheet] = useState(
    shouldKeepTaskSheetMounted
  )

  // Mounting happens immediately (adjusted during render); the effect only
  // handles the delayed unmount that lets the close animation finish.
  if (shouldKeepTaskSheetMounted && !shouldRenderTaskSheet) {
    setShouldRenderTaskSheet(true)
  }

  useEffect(() => {
    if (shouldKeepTaskSheetMounted) {
      return
    }

    const timeout = setTimeout(() => {
      setShouldRenderTaskSheet(false)
    }, 300)

    return () => {
      clearTimeout(timeout)
    }
  }, [shouldKeepTaskSheetMounted])

  // Task selection travels as `?task=` (sheet deep-link convention),
  // alongside the assignee filter this view already carries.
  const buildViewPath = useCallback(
    (targetView: MyTasksView, taskId?: string | null) => {
      const params = new URLSearchParams(searchParams.toString())
      // Keeps the view's other params (assignee) beside `?task=`.
      // The page's task is the first `task` sheet; others keep their place.
      setFirstSheetParam(params, 'task', taskId ?? null)
      const queryString = params.toString()
      return `/my/tasks/${targetView}${queryString ? `?${queryString}` : ''}`
    },
    [searchParams]
  )

  const handleOpenTask = useCallback(
    (taskId: string) => {
      selectTask(taskId)
    },
    [selectTask]
  )

  const handleSheetChange = useCallback(
    (open: boolean) => {
      if (open) {
        return
      }

      setCreateTaskContext(null)
      // `clear` closes locally first, then replaces the URL so Back doesn't
      // bounce straight back into the sheet.
      clearTask()
      startRefresh(() => {
        router.refresh()
      })
    },
    [clearTask, router, startRefresh]
  )

  const handleReorder = useCallback(
    (update: MyTasksBoardReorderUpdate) => {
      setEntries(update.nextEntries)

      startRefresh(async () => {
        try {
          await reorderMutation.mutateAsync({
            ...update.payload,
            assigneeId: selectedAssigneeId,
          })
          router.refresh()
        } catch {
          setEntries(update.previousEntries)
          // Cards' columns were moved on screen and some may have saved:
          // reload the board as saved.
          router.refresh()
        }
      })
    },
    [reorderMutation, router, selectedAssigneeId, startRefresh]
  )

  const totalTaskCount = visibleEntries.length

  // `?task=new` opens the create sheet (shared convention), so an "add task"
  // link is shareable; the local context only carries the seed defaults for
  // the column the create was started from.
  const handleStartCreateTask = useCallback(
    (status: MyTaskStatus = 'ON_DECK') => {
      setCreateTaskContext({
        status,
        assigneeId: user.id,
        projectId: null,
      })
      openCreateTask()
    },
    [openCreateTask, user.id]
  )

  const viewTabs = [
    {
      value: 'board',
      label: 'Board',
      href: buildViewPath('board', resolvedTaskId),
    },
    {
      value: 'calendar',
      label: 'Calendar',
      href: buildViewPath('calendar', resolvedTaskId),
    },
  ]

  // Every scope control builds on the query still loading, so quick picks
  // (or a pick right after Reset) keep each other instead of undoing them.
  const { update, hasActiveFilters, reset } = useListParams({
    basePath: `/my/tasks/${view}`,
    resetKeys: [],
    shallowKeys: ['q'],
    filters: {
      q: {},
      companyId: {},
      [HIDE_PARAM]: {},
      // Only admins can look at someone else's board.
      ...(isAdmin ? { assignee: { defaultValue: user.id } } : {}),
    },
  })

  const scopePickers = (
    <>
      <ClientSelector
        clients={clients}
        selectedClientId={boardScope.companyId}
        hiddenProjectTypes={boardScope.hiddenProjectTypes}
        onScopeChange={applyBoardScope}
        onNavigate={update}
      />
      {/* Sales users only ever see their own board. */}
      {isAdmin ? (
        <PersonSelector
          admins={admins}
          selectedUserId={selectedAssigneeId}
          currentUserId={user.id}
          onSelect={userId =>
            update({ assignee: userId === user.id ? undefined : userId })
          }
        />
      ) : null}
    </>
  )
  const scopeCount =
    (boardScope.companyId !== 'all' ? 1 : 0) +
    (boardScope.hiddenProjectTypes.length > 0 ? 1 : 0) +
    (selectedAssigneeId !== user.id ? 1 : 0)

  return (
    <PageShell
      breadcrumbs={crumbsForNav('/my/tasks/board')}
      tabs={viewTabs}
      activeTab={view}
      count={{
        label: 'tasks',
        total: totalTaskCount,
        filteredTotal: searchedEntries.length,
      }}
      primaryAction={
        <Button
          type='button'
          size='sm'
          onClick={() => handleStartCreateTask('ON_DECK')}
          aria-label='Create task'
        >
          <Plus className='h-4 w-4' />
          <ToolbarActionLabel label='Create task' />
        </Button>
      }
      // The board pins to the viewport (columns scroll internally) and needs
      // the min-h-0 clamp back; the calendar does the same.
      contentClassName='flex h-full min-h-0 flex-col gap-4 sm:gap-6'
    >
      {/* The same panel as a list: filter bar on top, the view below it. */}
      <PagePanel className={BOARD_PANEL_CLASS}>
        <FilterBar
          search={
            <SearchInput
              value={search}
              onCommit={value => update({ q: value })}
              placeholder='Search tasks…'
            />
          }
          activeFilterCount={scopeCount}
          showReset={hasActiveFilters}
          onReset={reset}
        >
          {scopePickers}
        </FilterBar>
        {view === 'board' ? (
          // Only truly empty when nothing is hidden either. With older DONE
          // tasks outside the window the board must still render, or its
          // "load previous two weeks" control never mounts and those tasks are
          // unreachable at any window size. A scope change in flight can empty
          // the board before the new client's tasks arrive, so the empty state
          // waits for the server there.
          visibleBoardEntries.length === 0 &&
          olderDoneCount === 0 &&
          !isScopePending ? (
            <ProjectsBoardEmpty message='No tasks assigned to you yet.' />
          ) : search &&
            olderDoneCount === 0 &&
            visibleBoardEntries.every(entry =>
              hiddenTaskIds.has(entry.taskId)
            ) ? (
            <ProjectsBoardEmpty message='No tasks match the current filters.' />
          ) : (
            <MyTasksBoard
              entries={visibleBoardEntries}
              hiddenTaskIds={hiddenTaskIds}
              taskLookup={taskLookup}
              renderAssignees={renderAssignees}
              getTaskCardOptions={getTaskCardOptions}
              onOpenTask={handleOpenTask}
              onReorder={handleReorder}
              activeTaskId={resolvedTaskId}
              scrollStorageKey={boardScrollStorageKey}
              onCreateTask={handleStartCreateTask}
              doneWeeks={doneWeeks}
              olderDoneCount={olderDoneCount}
              onLoadOlderDone={handleLoadOlderDone}
              isLoadingOlderDone={isLoadingOlderDone}
              doneWindowError={doneWindowError}
            />
          )
        ) : (
          <MyTasksCalendar
            entries={searchedEntries}
            taskLookup={taskLookup}
            renderAssignees={renderAssignees}
            onOpenTask={handleOpenTask}
            activeTaskId={resolvedTaskId}
            onDueDateChange={handleDueDateChange}
            onRefresh={handleCalendarRefresh}
            scrollStorageKey={calendarScrollStorageKey}
          />
        )}
      </PagePanel>
      {shouldRenderTaskSheet ? (
        <PageSheetEntry entity='task'>
          <TaskSheet
            open={isSheetOpen}
            onOpenChange={handleSheetChange}
            task={editingTaskMeta?.task}
            canManage
            admins={admins}
            currentUserId={user.id}
            defaultStatus={createTaskContext?.status ?? 'ON_DECK'}
            defaultDueOn={null}
            projects={allProjects}
            projectSelectionProjects={projectSelectionProjects}
            defaultProjectId={
              createTaskContext?.projectId ??
              editingTaskMeta?.project?.id ??
              null
            }
            // A create opened from a link defaults to you, like the column's
            // +, so the new task lands on your board.
            defaultAssigneeId={createTaskContext?.assigneeId ?? user.id}
          />
        </PageSheetEntry>
      ) : null}
    </PageShell>
  )
}

type TaskContextMeta = {
  clientLabel: string
  /** The client's company, opened from the card; null for other work. */
  clientCompanyId: string | null
  projectLabel: string
  /** The project's board. */
  projectHref: string | null
  layout: 'inline' | 'stacked'
  projectType: ProjectTypeValue
}

/**
 * `base` with `extra` folded in: new projects are appended, and a project in
 * both keeps `base`'s copy plus any of `extra`'s tasks it lacks.
 */
function mergeProjectTasks(
  base: ProjectWithRelations[],
  extra: ProjectWithRelations[]
): ProjectWithRelations[] {
  if (!extra.length) return base

  const extraById = new Map(extra.map(project => [project.id, project]))
  const merged = base.map(project => {
    const more = extraById.get(project.id)
    if (!more) return project
    const known = new Set(project.tasks.map(task => task.id))
    const added = more.tasks.filter(task => !known.has(task.id))
    return added.length
      ? { ...project, tasks: [...project.tasks, ...added] }
      : project
  })
  const baseIds = new Set(base.map(project => project.id))
  return [...merged, ...extra.filter(project => !baseIds.has(project.id))]
}

function buildTaskLookup(
  projects: ProjectWithRelations[],
  leadTasks: TaskWithRelations[]
): TaskLookup {
  const map: TaskLookup = new Map()

  projects.forEach(project => {
    project.tasks.forEach(task => {
      map.set(task.id, { task, project })
    })
  })
  leadTasks.forEach(task => {
    map.set(task.id, { task, project: null })
  })

  return map
}

function buildMemberDirectory(
  projects: ProjectWithRelations[],
  admins: DbUser[]
) {
  const directory = new Map<
    string,
    { name: string; avatarUrl: string | null }
  >()

  projects.forEach(project => {
    project.members.forEach(member => {
      const user = member.user
      const name =
        user.full_name?.trim() || user.email?.split('@')[0] || 'Unnamed user'
      directory.set(user.id, { name, avatarUrl: user.avatar_url })
    })
  })

  admins.forEach(admin => {
    const name =
      admin.full_name?.trim() || admin.email?.split('@')[0] || 'Administrator'
    directory.set(admin.id, { name, avatarUrl: admin.avatar_url })
  })

  return directory
}

function buildTaskContextLookup(
  lookup: TaskLookup
): Map<string, TaskContextMeta> {
  const map = new Map<string, TaskContextMeta>()

  lookup.forEach(({ project }, taskId) => {
    // A lead task's card shows its lead line instead.
    if (!project) return
    const clientLabel = resolveClientLabel(project)

    map.set(taskId, {
      clientLabel,
      clientCompanyId:
        project.type === 'CLIENT' ? (project.client?.company_id ?? null) : null,
      projectLabel: project.name,
      projectHref: projectTasksHref({
        projectSlug: project.slug,
        projectType: project.type,
        clientSlug: project.client?.slug ?? null,
      }),
      layout: 'stacked',
      projectType: project.type,
    })
  })

  return map
}

function resolveClientLabel(project: ProjectWithRelations): string {
  if (project.client?.name) {
    return project.client.name
  }

  if (project.type === 'PERSONAL') {
    return 'Personal'
  }

  if (project.type === 'INTERNAL') {
    return 'Internal'
  }

  return 'Unassigned'
}
