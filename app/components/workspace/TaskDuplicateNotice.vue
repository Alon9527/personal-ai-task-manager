<script setup lang="ts">
import { getTaskStatus, type Task } from '#shared/workspace'
defineProps<{ task: Task; disabled?: boolean }>()
const emit = defineEmits<{ open: []; confirm: [] }>()
const statuses = { inbox: '收集箱', todo: '待办', in_progress: '进行中', waiting: '等待中', done: '已完成', cancelled: '已取消' }
</script>

<template>
  <aside class="duplicate-notice" data-task-duplicate aria-label="疑似重复任务">
    <div role="status">
      <strong>疑似重复任务</strong>
      <p>{{ task.projectId ? '同一项目中' : '无项目任务中' }}已有「{{ task.title }}」 · {{ statuses[getTaskStatus(task)] }}。尚未新建。</p>
    </div>
    <div class="duplicate-actions">
      <button type="button" :disabled="disabled" data-open-duplicate @click="emit('open')">打开已有任务</button>
      <button type="button" :disabled="disabled" data-create-anyway @click="emit('confirm')">仍然新建</button>
    </div>
  </aside>
</template>

<style scoped>
.duplicate-notice{margin:8px 0;padding:10px 14px;border:1px solid #dcc682;border-radius:8px;background:#fffae9;color:#58480f;font-size:13px;overflow:auto;overflow-wrap:anywhere}
.duplicate-notice p{margin:4px 0}.duplicate-actions{display:flex;flex-wrap:wrap;gap:8px}
.duplicate-actions button{padding:4px 9px;border:1px solid #d1c391;border-radius:5px;background:#fff;color:#57470e;cursor:pointer}
.duplicate-actions button:focus-visible{outline:2px solid #7750ff;outline-offset:2px}
</style>
