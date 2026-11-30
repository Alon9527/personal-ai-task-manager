import { shallowRef, watch } from 'vue'
import type { Task } from '#shared/workspace'
import { findTaskDuplicate } from '../utils/task-duplicate'

export const TASK_LIST_NOT_READY = '任务列表尚未就绪，请待加载完成后重试。'

export function useTaskDuplicateCheck(tasks: () => readonly Task[], title: () => string, projectId: () => string | null) {
  const warning = shallowRef<Task | null>(null)
  const reset = () => { warning.value = null }
  watch([title, projectId], reset, { flush: 'sync' })

  function check(createAnyway = false) {
    const previous = warning.value
    const match = findTaskDuplicate(tasks(), title(), projectId())
    if (createAnyway && previous && match?.id === previous.id && match.title === previous.title) {
      reset()
      return true
    }
    warning.value = match
    return !match && !createAnyway
  }

  function openExisting(open: (task: Task) => void) {
    const previous = warning.value
    if (!previous) return
    const match = findTaskDuplicate(tasks(), title(), projectId())
    if (match?.id !== previous.id || match.title !== previous.title) { warning.value = match; return }
    reset()
    open(match)
  }

  return { warning, check, openExisting, reset }
}
