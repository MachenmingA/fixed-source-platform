<template>
  <span class="count-up">{{ display }}</span>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  value: { type: [Number, String], default: 0 },
  duration: { type: Number, default: 900 },
  decimals: { type: Number, default: 0 }
})

const display = ref('')
let frame = 0
let current = 0

function targetValue() {
  const number = Number(props.value)
  return Number.isFinite(number) ? number : null
}

function format(value) {
  if (!Number.isFinite(value)) return String(props.value ?? '')
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: props.decimals,
    maximumFractionDigits: props.decimals
  })
}

function animate(to) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    current = to
    display.value = format(to)
    return
  }
  cancelAnimationFrame(frame)
  const from = current
  const start = performance.now()
  const duration = Math.max(1, props.duration)
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - progress, 4)
    current = from + (to - from) * eased
    display.value = format(current)
    if (progress < 1) frame = requestAnimationFrame(tick)
    else {
      current = to
      display.value = format(to)
    }
  }
  frame = requestAnimationFrame(tick)
}

onMounted(() => {
  const target = targetValue()
  if (target == null) {
    display.value = String(props.value ?? '')
    return
  }
  animate(target)
})

watch(
  () => props.value,
  () => {
    const target = targetValue()
    if (target == null) {
      display.value = String(props.value ?? '')
      return
    }
    animate(target)
  }
)

onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<style scoped>
.count-up { font-variant-numeric: tabular-nums; }
</style>
