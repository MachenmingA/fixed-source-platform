<template>
  <el-tooltip
    :content="text"
    effect="dark"
    placement="top"
    :fallback-placements="['bottom', 'right', 'left']"
    :show-after="120"
    popper-class="help-tip-popper"
  >
    <span class="help-tip" role="img" :aria-label="text" tabindex="0">
      <el-icon><QuestionFilled /></el-icon>
    </span>
  </el-tooltip>
</template>

<script setup>
import { QuestionFilled } from '@element-plus/icons-vue'

defineProps({
  text: { type: String, required: true }
})
</script>

<style scoped>
.help-tip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 4px;
  color: #9aa8b7;
  font-size: 11px;
  cursor: help;
  vertical-align: middle;
  transition: color 0.15s ease;
}
.help-tip:hover,
.help-tip:focus-visible {
  color: #2563eb;
  outline: none;
}
</style>

<style>
.help-tip-popper {
  max-width: 320px;
  line-height: 1.65;
  font-size: 12px;
}
</style>
