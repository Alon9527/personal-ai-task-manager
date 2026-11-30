import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { createDenseToday } from '../fixtures/today-dense'
import { createWorkspaceModel } from '../../app/models/workspace-model'
import { LocalWorkspaceGateway } from '../../app/data/local-workspace-gateway'
const injected = vi.hoisted(() => ({ workspace:null as ReturnType<typeof createWorkspaceModel> | null }))
vi.mock('../../app/composables/useWorkspace', () => ({ useWorkspace:() => injected.workspace }))
import SuiteToday from '../../app/components/suite/SuiteToday.vue'
import SuiteTaskRow from '../../app/components/suite/SuiteTaskRow.vue'
import WorkspaceOverlays from '../../app/components/workspace/WorkspaceOverlays.vue'
const wrappers: Array<{unmount:()=>void}> = []
async function mountToday() {
  const wrapper = await mountSuspended(SuiteToday)
  wrappers.push(wrapper)
  return wrapper
}
beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('personal-ai-workspace:v1', JSON.stringify(createDenseToday()))
  injected.workspace = createWorkspaceModel(new LocalWorkspaceGateway(localStorage))
  await injected.workspace.load()
})
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks() })
it('shows all 24 active tasks and defaults 29 completed tasks to collapsed', async () => {
  const w = await mountToday()
  expect(w.findAll('[data-today-section="next"] [data-task-row]')).toHaveLength(1)
  expect(w.findAll('[data-today-section="other"] [data-task-row]')).toHaveLength(23)
  expect(w.get('[data-today-section="completed"] header').text()).toContain('29')
  expect(w.findAll('[data-today-section="completed"] [data-task-row]')).toHaveLength(0)
  expect(w.get('[aria-label="展开已完成"]').attributes('aria-expanded')).toBe('false')
})
it('places one quick capture before the task groups, after controls', async () => {
  const w = await mountToday()
  expect(w.findAll('[data-quick-add]')).toHaveLength(1)
  const markup = w.html()
  expect(markup.indexOf('today-controls')).toBeLessThan(markup.indexOf('data-quick-add'))
  expect(markup.indexOf('data-quick-add')).toBeLessThan(markup.indexOf('data-today-section'))
})
it('retains independent saved group choices and supports all completed rows', async () => {
  const w = await mountToday()
  await w.get('[aria-label="展开已完成"]').trigger('click')
  await w.get('[aria-label="收起其他待办"]').trigger('click')
  expect(w.findAll('[data-today-section="completed"] [data-task-row]')).toHaveLength(29)
  expect(w.findAll('[data-today-section="next"] [data-task-row]')).toHaveLength(1)
  expect(JSON.parse(localStorage.getItem('personal-ai-today-groups:v2')!)).toEqual({next:false,other:true,completed:false})
  w.unmount()
  const again = await mountToday()
  expect(again.get('[aria-label="展开其他待办"]').exists()).toBe(true)
  expect(again.findAll('[data-today-section="completed"] [data-task-row]')).toHaveLength(29)
})
it('completes and restores the same task ID through the existing workspace', async () => {
  const w = await mountToday()
  const id = createDenseToday().tasks[1]!.id
  await w.get('[aria-label="完成 碳棉三维视频"]').trigger('click'); await flushPromises()
  expect(injected.workspace!.tasks.value.find(t=>t.id===id)?.status).toBe('done')
  expect(w.get('[data-today-section="completed"] header').text()).toContain('30')
  await w.get('[aria-label="展开已完成"]').trigger('click')
  await w.get('[aria-label="恢复 碳棉三维视频"]').trigger('click'); await flushPromises()
  expect(injected.workspace!.tasks.value.find(t=>t.id===id)?.status).toBe('todo')
})
it('uses compact rows only outside focus and hides empty metadata with a usable action disclosure', async () => {
  const w = await mountToday()
  const row = w.get('[data-today-section="other"] [data-task-row]')
  expect(row.classes()).toContain('is-compact')
  expect(row.text()).not.toContain('未安排日期')
  expect(row.get('.suite-task-title').attributes('title')).toContain('碳棉三维视频')
  expect(row.get('summary').attributes('aria-label')).toBe('更多操作 碳棉三维视频')
  expect(row.find('[data-task-delete]').exists()).toBe(true)
  expect(w.get('[data-today-section="next"] [data-task-row]').classes()).not.toContain('is-compact')
})
it('does not change shared row default controls used by other pages', async () => {
  const w = await mountSuspended(SuiteTaskRow,{props:{task:createDenseToday().tasks[1]!}}); wrappers.push(w)
  expect(w.find('summary').exists()).toBe(false)
  expect(w.get('[aria-label="删除 碳棉三维视频"]').exists()).toBe(true)
})
it('moves a task in both directions from its Today menu and retains each choice after reloading', async () => {
  const w = await mountToday()
  const ws = injected.workspace!
  const task = createDenseToday().tasks[1]!
  const row = `[data-task-id="${task.id}"]`
  for (const [group, destination, label, checked] of [
    ['other', 'next', '设为今日重点', true],
    ['next', 'other', '移出今日重点', false],
  ] as const) {
    const source = w.get(`[data-today-section="${group}"] ${row}`)
    await source.get('summary').trigger('click')
    const button = source.findAll('details button').find(item => item.text() === label)
    expect(button, label).toBeDefined()
    await button!.trigger('click')
    await flushPromises()
    expect(w.find(`[data-today-section="${group}"] ${row}`).exists()).toBe(false)
    expect(w.find(`[data-today-section="${destination}"] ${row}`).exists()).toBe(true)
    expect(w.get('.suite-metrics strong').text()).toBe(checked ? '2' : '1')
    await ws.load()
    expect(ws.tasks.value.find(t => t.id === task.id)).toMatchObject({
      isFocus: checked, status: task.status, projectId: task.projectId, priority: task.priority,
    })
    expect(w.find(`[data-today-section="${destination}"] ${row}`).exists()).toBe(true)
  }
})
it('shows a failed focus save, retains the original group, and allows retry', async () => {
  const w = await mountToday()
  const overlays = await mountSuspended(WorkspaceOverlays, { global: { stubs: { teleport: true } } })
  wrappers.push(overlays)
  const task = createDenseToday().tasks[1]!
  const row = `[data-task-id="${task.id}"]`
  const source = w.get(`[data-today-section="other"] ${row}`)
  await source.get('summary').trigger('click')
  const button = source.findAll('details button').find(item => item.text() === '设为今日重点')
  expect(button).toBeDefined()
  const write = vi.spyOn(LocalWorkspaceGateway.prototype, 'updateTask').mockRejectedValueOnce(new Error('无法保存本地数据'))
  await button!.trigger('click')
  await flushPromises()
  expect(overlays.get('[role="status"]').text()).toContain('无法保存本地数据')
  expect(w.find(`[data-today-section="other"] ${row}`).exists()).toBe(true)
  await injected.workspace!.load()
  expect(injected.workspace!.tasks.value.find(t => t.id === task.id)?.isFocus).toBe(false)
  write.mockRestore()
  if (!source.get('details').element.open) await source.get('summary').trigger('click')
  await button!.trigger('click')
  await flushPromises()
  expect(w.find(`[data-today-section="next"] ${row}`).exists()).toBe(true)
})
it('keeps focus actions out of completed rows and compact rows on other pages', async () => {
  const w = await mountToday()
  await w.get('[aria-label="展开已完成"]').trigger('click')
  const otherPage = await mountSuspended(SuiteTaskRow, { props: { task: createDenseToday().tasks[1]!, compact: true } })
  wrappers.push(otherPage)
  for (const menu of [w.get('[data-today-section="completed"] details'), otherPage.get('details')]) {
    expect(menu.findAll('button').map(button => button.text())).toEqual(['编辑任务', '删除任务'])
  }
})
it('also toggles focus from the Today agenda, but never for completed or cancelled tasks', async () => {
  const ws = injected.workspace!
  const tasks = createDenseToday().tasks
  const active = tasks[1]!, cancelled = tasks[2]!, done = tasks[24]!
  await ws.updateTask(cancelled.id, { status: 'cancelled' })
  const w = await mountToday()
  await w.get('.view-tabs button:last-child').trigger('click')
  const row = (id: string) => w.get(`[data-agenda-view] [data-task-id="${id}"]`)
  for (const excluded of [done, cancelled]) {
    expect(row(excluded.id).text()).not.toMatch(/设为今日重点|移出今日重点/)
  }
  for (const [checked, label] of [[true, '设为今日重点'], [false, '移出今日重点']] as const) {
    expect(row(active.id).find('summary').exists()).toBe(true)
    await row(active.id).get('summary').trigger('click')
    const action = row(active.id).findAll('details button').find(b => b.text() === label)
    expect(action, label).toBeDefined()
    await action!.trigger('click')
    await flushPromises()
    await ws.load()
    expect(ws.tasks.value.find(t => t.id === active.id)?.isFocus).toBe(checked)
    expect(w.get('.suite-metrics strong').text()).toBe(checked ? '2' : '1')
  }
})
it('migrates valid legacy choices without sharing future writes with the old page', async () => {
  localStorage.setItem('personal-ai-today-groups:v1',JSON.stringify({next:true,other:false,completed:false}))
  const w=await mountToday()
  expect(w.get('[aria-label="展开今日重点"]').exists()).toBe(true)
  expect(w.findAll('[data-today-section="completed"] [data-task-row]')).toHaveLength(29)
  await w.get('[aria-label="收起已完成"]').trigger('click')
  expect(JSON.parse(localStorage.getItem('personal-ai-today-groups:v1')!).completed).toBe(false)
  expect(JSON.parse(localStorage.getItem('personal-ai-today-groups:v2')!).completed).toBe(true)
})
it('ignores corrupted group preferences and still renders all pending tasks', async () => {
  localStorage.setItem('personal-ai-today-groups:v2','not JSON')
  const w=await mountToday()
  expect(w.findAll('[data-today-section="other"] [data-task-row]')).toHaveLength(23)
  expect(w.get('[aria-label="展开已完成"]').exists()).toBe(true)
})

function loadProjectSortFixture() {
  const document = createDenseToday()
  const first = document.projects[0]!
  first.name = '自定义交付项目'
  first.sortOrder = 1
  const second = { ...first, id: '10000000-0000-4000-8000-000000000002', sortOrder: 0 }
  document.projects.push(second)
  document.tasks[1]!.projectId = second.id
  document.tasks[4]!.projectId = second.id
  injected.workspace!.document.value = document
  return { document, first, second }
}

it('sorts Today by actual project IDs while retaining all rows, filters and manual order without saving', async () => {
  const { document } = loadProjectSortFixture()
  const w = await mountToday()
  const rowIds = (key = 'other') => w.findAll(`[data-today-section="${key}"] [data-task-row]`).map(row => row.attributes('data-task-id'))
  const original = rowIds()
  const persisted = localStorage.getItem('personal-ai-workspace:v1')
  const before = JSON.stringify(injected.workspace!.document.value)
  expect(w.find('option[value="project"]').exists()).toBe(true)
  await w.get('[aria-label="任务排序"]').setValue('project')
  expect(rowIds()).toHaveLength(23)
  expect(rowIds().slice(0, 2)).toEqual([document.tasks[1]!.id, document.tasks[4]!.id])
  expect(rowIds().slice(-7)).toEqual([3, 6, 9, 12, 15, 18, 21].map(i => document.tasks[i]!.id))
  await w.get('[aria-label="展开已完成"]').trigger('click')
  expect(rowIds('completed')).toHaveLength(29)
  await w.get('[aria-label="筛选任务"]').trigger('click')
  await w.get('[aria-label="筛选关键词"]').setValue('碳棉')
  expect(rowIds()).toEqual([document.tasks[1]!.id])
  await w.get('[aria-label="筛选关键词"]').setValue('')
  await w.get('[aria-label="任务排序"]').setValue('manual')
  expect(rowIds()).toEqual(original)
  expect(JSON.stringify(injected.workspace!.document.value)).toBe(before)
  expect(localStorage.getItem('personal-ai-workspace:v1')).toBe(persisted)
})

it('responds to project renames, additions and sidebar order changes without built-in project names', async () => {
  const { document, first, second } = loadProjectSortFixture()
  const w = await mountToday()
  expect(w.find('option[value="project"]').exists()).toBe(true)
  await w.get('[aria-label="任务排序"]').setValue('project')
  const rows = () => w.findAll('[data-today-section="other"] [data-task-row]')
  expect(rows()[0]!.attributes('data-task-id')).toBe(document.tasks[1]!.id)
  injected.workspace!.document.value.projects[1]!.name = '季度客户拍摄'
  await flushPromises()
  expect(rows()[0]!.text()).toContain('季度客户拍摄')
  const newProject = { ...first, id: '10000000-0000-4000-8000-000000000003', name: '展会物料', sortOrder: 0 }
  injected.workspace!.document.value.projects[1]!.sortOrder = 2
  injected.workspace!.document.value.projects.push(newProject)
  injected.workspace!.document.value.tasks[3]!.projectId = newProject.id
  await flushPromises()
  expect(rows()[0]!.attributes('data-task-id')).toBe(document.tasks[3]!.id)
  expect(rows()[0]!.text()).toContain('展会物料')
  expect(rows().map(row => row.attributes('data-task-id')).slice(-8, -6))
    .toEqual([document.tasks[1]!.id, document.tasks[4]!.id])
  expect(injected.workspace!.projects.value.map(p => p.id)).toEqual([newProject.id, first.id, second.id])
})

it('shows every checked active task in the selected sort order, even beyond three', async () => {
  const { document } = loadProjectSortFixture()
  for (const index of [1, 2, 4]) injected.workspace!.document.value.tasks[index]!.isFocus = true
  const w = await mountToday()
  const focusIds = () => w.findAll('[data-today-section="next"] [data-task-row]').map(row => row.attributes('data-task-id'))
  expect(focusIds()).toEqual([0, 1, 2, 4].map(i => document.tasks[i]!.id))
  await w.get('[aria-label="任务排序"]').setValue('project')
  expect(focusIds()).toEqual([1, 4, 2, 0].map(i => document.tasks[i]!.id))
  expect(w.findAll('[data-today-section="other"] [data-task-row]')).toHaveLength(20)
  expect(w.get('.suite-metrics strong').text()).toBe('4')
})

it('returns an unchecked task to other only after saving, without promoting other tasks', async () => {
  const ws = injected.workspace!
  const [first, second] = createDenseToday().tasks
  await ws.updateTask(first!.id, { importance: 'important', status: 'waiting' })
  await ws.updateTask(second!.id, { status: 'in_progress' })
  const w = await mountToday()
  const overlays = await mountSuspended(WorkspaceOverlays, { global: { stubs: { teleport: true } } })
  wrappers.push(overlays)
  const row = `[data-task-id="${first!.id}"]`
  await w.get(`[data-today-section="next"] ${row} .suite-task-title`).trigger('click')
  await overlays.get('input[name="isFocus"]').setValue(false)
  expect(w.find(`[data-today-section="next"] ${row}`).exists()).toBe(true)
  await overlays.get('.task-editor form').trigger('submit')
  await flushPromises()
  expect(overlays.find('.task-editor').exists()).toBe(false)
  expect(w.find(`[data-today-section="other"] ${row}`).exists()).toBe(true)
  expect(w.findAll('[data-today-section="next"] [data-task-row]')).toHaveLength(0)
  expect(w.get('.suite-metrics strong').text()).toBe('0')
  await ws.load()
  expect(ws.tasks.value.find(task => task.id === first!.id)).toMatchObject({ isFocus: false, importance: 'important', status: 'waiting' })
  expect(w.find(`[data-today-section="other"] ${row}`).exists()).toBe(true)
})
