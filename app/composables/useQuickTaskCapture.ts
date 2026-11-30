import { ref } from 'vue'
import type { CreateTaskInput } from '../data/workspace-gateway'
import { TASK_LIST_NOT_READY, useTaskDuplicateCheck } from './useTaskDuplicateCheck'

export function useQuickTaskCapture(projectId: () => string | null, defaults: () => Pick<CreateTaskInput, 'status' | 'dueDate'>) {
  const workspace = useWorkspace()
  const ui = useWorkspaceUi()
  const title = ref(''), saving = ref(false), error = ref('')
  const duplicate = useTaskDuplicateCheck(() => workspace.tasks.value, () => title.value, projectId)

  async function save(createAnyway = false) {
    const draft = title.value
    if (!draft.trim() || saving.value) return
    if (!workspace.ready.value) { error.value = TASK_LIST_NOT_READY; return }
    error.value = ''
    if (!duplicate.check(createAnyway)) return
    saving.value = true
    try {
      await workspace.createManualTask({
        title: draft.trim(), projectId: projectId(), ...defaults(), description: '', priority: null,
        dueTime: null, isFocus: false, importance: 'normal', estimatedMinutes: null, reminderAt: null, milestoneId: null,
      })
      if (title.value === draft) title.value = ''
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : '添加失败，请重试'
    } finally { saving.value = false }
  }

  function openExisting() {
    if (!saving.value) duplicate.openExisting(task => ui.openEditTask(task.id))
  }

  return { title, saving, error, save, warning: duplicate.warning, openExisting }
}
