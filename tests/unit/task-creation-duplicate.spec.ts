import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDemoWorkspace, DEMO_PROJECT_IDS } from '../../app/data/demo-workspace'
import { LocalWorkspaceGateway, LOCAL_WORKSPACE_STORAGE_KEY } from '../../app/data/local-workspace-gateway'
import { createWorkspaceModel } from '../../app/models/workspace-model'
import { useWorkspaceUi } from '../../app/composables/useWorkspaceUi'
import WorkspaceOverlays from '../../app/components/workspace/WorkspaceOverlays.vue'
import CalendarPage from '../../app/pages/calendar.vue'
import TodayPage from '../../app/pages/index.vue'
import InboxPage from '../../app/pages/inbox.vue'

const injected = vi.hoisted(() => ({ workspace: null as ReturnType<typeof createWorkspaceModel> | null }))
mockNuxtImport('useWorkspace', () => () => injected.workspace)
const wrappers: Array<{ unmount(): void }> = []
let gateway: LocalWorkspaceGateway
const existingTitle = 'EK9338 核对厨房样品包装清单'
const similarTitle = 'EK9338 核对厨房样品的包装清单'
const stubs = { UIcon: true, Teleport: true, VoiceInputButton: true, ProjectEditorDialog: true, MilestoneEditorDialog: true, QuarterGoalEditorDialog: true, DeleteConfirmDialog: true, DataBridgeDialog: true, WorkspaceCommandPalette: true, WorkspaceInfoDialog: true }
async function seed(projectId: string | null, title = existingTitle, deleted = false) {
  const doc = createDemoWorkspace()
  const original = { ...doc.tasks[0]!, title, description: '保留原始描述', projectId, deletedAt: deleted ? '2026-01-01T00:00:00.000Z' : null }
  doc.tasks = [original]
  localStorage.setItem(LOCAL_WORKSPACE_STORAGE_KEY, JSON.stringify(doc))
  gateway = new LocalWorkspaceGateway(localStorage)
  injected.workspace = createWorkspaceModel(gateway)
  await injected.workspace.load()
  return original
}
beforeEach(() => { localStorage.clear(); useWorkspaceUi().closeTaskEditor() })
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks() })

it.each([
  { name: 'Today', page: TodayPage, route: '/', projectId: null, input: '[aria-label="快速添加任务"]', form: '[data-quick-add]' },
  { name: '项目 Today', page: TodayPage, route: '/?project=' + DEMO_PROJECT_IDS.personal, projectId: DEMO_PROJECT_IDS.personal, input: '[aria-label="快速添加任务"]', form: '[data-quick-add]' },
  { name: '收集箱', page: InboxPage, route: '/inbox', projectId: DEMO_PROJECT_IDS.inbox, input: '[aria-label="快速记录收集箱"]', form: '.suite-capture form' },
])('$name: repeat submit never approves a duplicate; opening the existing task does not write', async ({ page, route, projectId, input, form }) => {
  const original = await seed(projectId)
  const w = await mountSuspended(page, { route, global: { stubs } }); wrappers.push(w)
  await w.get(input).setValue(similarTitle)
  await w.get(form).trigger('submit'); await flushPromises()
  expect(injected.workspace!.tasks.value).toEqual([original])
  expect(w.get('[data-task-duplicate]').text()).toContain(existingTitle)
  await w.get(form).trigger('submit'); await flushPromises()
  expect(injected.workspace!.tasks.value).toHaveLength(1)
  await w.get('[data-open-duplicate]').trigger('click')
  expect(useWorkspaceUi().taskEditor.value.taskId).toBe(original.id)
  expect(injected.workspace!.tasks.value).toEqual([original])
})

it('allows explicit creation as a separate task, never merging its fields into the original', async () => {
  const original = await seed(DEMO_PROJECT_IDS.personal)
  useWorkspaceUi().openNewTask(DEMO_PROJECT_IDS.personal)
  const w = await mountSuspended(WorkspaceOverlays, { global: { stubs } }); wrappers.push(w)
  await w.get('[name=title]').setValue('ｅｋ９３３８：核对厨房样品包装清单！')
  await w.get('[name=description]').setValue('另一批样品')
  await w.get('form').trigger('submit'); await flushPromises()
  expect(injected.workspace!.tasks.value).toEqual([original])
  await w.get('[data-create-anyway]').trigger('click'); await flushPromises()
  expect(injected.workspace!.tasks.value).toHaveLength(2)
  expect(injected.workspace!.tasks.value.find(t => t.id === original.id)).toEqual(original)
  expect(injected.workspace!.tasks.value.find(t => t.id !== original.id)?.description).toBe('另一批样品')
})

it('invalidates the warning on project or title change, and does not warn while editing', async () => {
  const original = await seed(DEMO_PROJECT_IDS.personal)
  useWorkspaceUi().openNewTask(DEMO_PROJECT_IDS.personal)
  const w = await mountSuspended(WorkspaceOverlays, { global: { stubs } }); wrappers.push(w)
  await w.get('[name=title]').setValue(existingTitle)
  await w.get('form').trigger('submit')
  expect(w.find('[data-task-duplicate]').exists()).toBe(true)
  await w.get('[name=projectId]').setValue('')
  expect(w.find('[data-create-anyway]').exists()).toBe(false)
  await w.get('[name=projectId]').setValue(DEMO_PROJECT_IDS.personal)
  await w.get('form').trigger('submit')
  expect(w.find('[data-task-duplicate]').exists()).toBe(true)
  await w.get('[name=title]').setValue(similarTitle)
  expect(w.find('[data-create-anyway]').exists()).toBe(false)
  await w.get('form').trigger('submit')
  await w.get('[data-open-duplicate]').trigger('click'); await flushPromises()
  expect(useWorkspaceUi().taskEditor.value.taskId).toBe(original.id)
  await w.get('[name=description]').setValue('原任务新描述')
  await w.get('form').trigger('submit'); await flushPromises()
  expect(injected.workspace!.tasks.value).toHaveLength(1)
  expect(injected.workspace!.tasks.value[0]?.description).toBe('原任务新描述')
})

it('opens the existing task in the calendar inline editor', async () => {
  const original = await seed(null)
  const w = await mountSuspended(CalendarPage, { route: '/calendar', global: { stubs } }); wrappers.push(w)
  await w.get('.suite-heading .suite-primary').trigger('click')
  await w.get('[name=title]').setValue(existingTitle)
  await w.get('form').trigger('submit'); await flushPromises()
  expect(injected.workspace!.tasks.value).toEqual([original])
  await w.get('[data-open-duplicate]').trigger('click'); await flushPromises()
  expect(w.get('.suite-inline-editor h2').text()).toBe('编辑任务')
  expect(w.get('[name=description]').element).toHaveProperty('value', original.description)
  expect(useWorkspaceUi().taskEditor.value.open).toBe(false)
})

it('requires a fresh choice if a better matching candidate appears while the warning is visible', async () => {
  await seed(null)
  const w = await mountSuspended(TodayPage, { route: '/', global: { stubs } }); wrappers.push(w)
  await w.get('[aria-label="快速添加任务"]').setValue(similarTitle)
  await w.get('[data-quick-add]').trigger('submit')
  expect(w.get('[data-task-duplicate]').text()).toContain(existingTitle)
  await injected.workspace!.createTask({ title: similarTitle, projectId: null, description: '', priority: null, dueDate: null, dueTime: null, isFocus: false, milestoneId: null })
  await w.get('[data-create-anyway]').trigger('click'); await flushPromises()
  expect(w.get('[data-task-duplicate]').text()).toContain(similarTitle)
  expect(injected.workspace!.tasks.value).toHaveLength(2)
  const button = w.get('[data-create-anyway]').element
  button.dispatchEvent(new Event('click', { bubbles: true }))
  button.dispatchEvent(new Event('click', { bubbles: true }))
  await flushPromises()
  expect(injected.workspace!.tasks.value).toHaveLength(3)
})

it.each(['quick', 'editor'])('%s: does not create based on an uninitialised task list', async entry => {
  await seed(null)
  useWorkspaceUi().openNewTask()
  const w = entry === 'quick'
    ? await mountSuspended(TodayPage, { route: '/', global: { stubs } })
    : await mountSuspended(WorkspaceOverlays, { global: { stubs } })
  wrappers.push(w)
  const workspace = injected.workspace!
  workspace.ready.value = false
  workspace.document.value = { ...workspace.document.value, tasks: [] }
  await w.get(entry === 'quick' ? '[aria-label="快速添加任务"]' : '[name=title]').setValue(existingTitle)
  await w.get(entry === 'quick' ? '[data-quick-add]' : 'form').trigger('submit'); await flushPromises()
  expect(w.text()).toContain('任务列表尚未就绪')
  await workspace.load()
  expect(workspace.tasks.value).toHaveLength(1)
  await w.get(entry === 'quick' ? '[data-quick-add]' : 'form').trigger('submit')
  expect(w.get('[data-task-duplicate]').text()).toContain(existingTitle)
})

it.each(['editor', 'calendar'])('%s and quick capture cannot queue two creates from the same stale list', async entry => {
  await seed(null, '另一件事情')
  const quick = await mountSuspended(TodayPage, { route: '/', global: { stubs } })
  useWorkspaceUi().openNewTask()
  const editor = entry === 'editor'
    ? await mountSuspended(WorkspaceOverlays, { global: { stubs } })
    : await mountSuspended(CalendarPage, { route: '/calendar', global: { stubs } })
  wrappers.push(quick, editor)
  if (entry === 'calendar') await editor.get('.suite-heading .suite-primary').trigger('click')

  let release!: () => void
  const deferred = new Promise<void>(resolve => { release = resolve })
  const persist = gateway.createTask.bind(gateway)
  const writes = vi.spyOn(gateway, 'createTask').mockImplementationOnce(async input => { await deferred; return persist(input) })
  await quick.get('[aria-label="快速添加任务"]').setValue(existingTitle)
  await editor.get('[name=title]').setValue(existingTitle)
  const quickFirst = entry === 'editor'
  const first = quickFirst ? quick.get('[data-quick-add]') : editor.get('form')
  const second = quickFirst ? editor.get('form') : quick.get('[data-quick-add]')
  const blocked = quickFirst ? editor : quick
  try {
    await first.trigger('submit'); await flushPromises()
    expect(writes).toHaveBeenCalledTimes(1)
    await second.trigger('submit'); await flushPromises()
    expect(blocked.text()).toContain('另一项任务正在创建')
    expect(blocked.get(quickFirst ? '[name=title]' : '[aria-label="快速添加任务"]').element).toHaveProperty('value', existingTitle)
  } finally { release(); await flushPromises() }
  expect(writes).toHaveBeenCalledTimes(1)
  await second.trigger('submit'); await flushPromises()
  expect(blocked.get('[data-task-duplicate]').text()).toContain(existingTitle)
  expect(writes).toHaveBeenCalledTimes(1)
})

it('still checks a confirmed write against the next draft if refreshing the list fails', async () => {
  await seed(null, '另一件事情')
  const w = await mountSuspended(TodayPage, { route: '/', global: { stubs } }); wrappers.push(w)
  const writes = vi.spyOn(gateway, 'createTask')
  vi.spyOn(gateway, 'loadWorkspace').mockRejectedValueOnce(new Error('列表读取失败'))
  await w.get('[aria-label="快速添加任务"]').setValue(existingTitle)
  await w.get('[data-quick-add]').trigger('submit'); await flushPromises()
  expect(writes).toHaveBeenCalledTimes(1)
  expect(injected.workspace!.error.value).toBe('列表读取失败')
  await w.get('[aria-label="快速添加任务"]').setValue(similarTitle)
  await w.get('[data-quick-add]').trigger('submit'); await flushPromises()
  expect(writes).toHaveBeenCalledTimes(1)
  expect(w.get('[data-task-duplicate]').text()).toContain(existingTitle)
})

it.each([
  { reason: 'matching model only', source: 'EK9338-MBS 拍摄广告', title: 'EK9338-MBS 更新包装', projectId: null, deleted: false },
  { reason: 'different models, identical action', source: existingTitle, title: existingTitle.replace('9338', '9339'), projectId: null, deleted: false },
  { reason: 'different projects', source: existingTitle, title: existingTitle, projectId: DEMO_PROJECT_IDS.personal, deleted: false },
  { reason: 'trashed task', source: existingTitle, title: existingTitle, projectId: null, deleted: true },
])('does not flag $reason', async ({ source, title, projectId, deleted }) => {
  await seed(projectId, source, deleted)
  const w = await mountSuspended(TodayPage, { route: '/', global: { stubs } }); wrappers.push(w)
  const before = injected.workspace!.tasks.value.length
  await w.get('[aria-label="快速添加任务"]').setValue(title)
  await w.get('[data-quick-add]').trigger('submit'); await flushPromises()
  expect(w.find('[data-task-duplicate]').exists()).toBe(false)
  expect(injected.workspace!.tasks.value).toHaveLength(before + 1)
})
