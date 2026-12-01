import { useState } from 'react'

import type { Mark } from './annotate'

/** The marks with undo and redo; every change is one step. */
export function useMarkHistory(initial: Mark[]) {
  const [marks, setMarks] = useState<Mark[]>(initial)
  const [past, setPast] = useState<Mark[][]>([])
  const [future, setFuture] = useState<Mark[][]>([])

  /** Records a change; `before` when the marks already moved live. */
  const commit = (next: Mark[], before: Mark[] = marks) => {
    setPast([...past, before])
    setFuture([])
    setMarks(next)
  }
  const undo = () => {
    const previous = past.at(-1)
    if (!previous) return false
    setPast(past.slice(0, -1))
    setFuture([marks, ...future])
    setMarks(previous)
    return true
  }
  const redo = () => {
    const [next, ...rest] = future
    if (!next) return false
    setFuture(rest)
    setPast([...past, marks])
    setMarks(next)
    return true
  }

  return {
    marks,
    /** Shows a change while it is dragged, before it is committed. */
    preview: setMarks,
    commit,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  }
}
