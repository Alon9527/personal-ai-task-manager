<script setup lang="ts">
defineProps<{ model?: string, disabled: boolean }>()
const emit = defineEmits<{ allow: [], cancel: [] }>()
</script>
<template>
  <div class="chat-notice" data-brief-consent>
    <p>模型或连接已变化。允许将任务、项目和目标等工作区摘要交给「{{ model || '所选模型' }}」生成本次简报吗？不发送聊天历史、附图或待确认方案。</p>
    <button type="button" data-allow-brief :disabled="disabled" @click="emit('allow')">允许生成本次简报</button>
    <button type="button" data-cancel-brief @click="emit('cancel')">取消</button>
  </div>
</template>
<style scoped>
p{margin:0 0 8px;line-height:1.65}button{margin-right:6px;padding:7px 10px;border:1px solid #d8d1f3;border-radius:7px;background:#fff;color:#6450c0;cursor:pointer}button:disabled{opacity:.5;cursor:wait}button:focus-visible{outline:2px solid #7750ff;outline-offset:2px}
</style>
