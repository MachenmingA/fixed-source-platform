<template>
  <div ref="el" class="echart" :style="{ height }"></div>
</template>

<script setup>
import * as echarts from 'echarts'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  option: { type: Object, default: () => ({}) },
  height: { type: String, default: '280px' }
})

const emit = defineEmits(['click'])

const el = ref(null)
let chart = null
let resizeObserver = null

function readToken(style, name, fallback) {
  return style.getPropertyValue(name).trim() || fallback
}

function render() {
  if (!el.value) return
  if (!chart) {
    chart = echarts.init(el.value)
    chart.on('click', (params) => emit('click', params))
  }
  const style = getComputedStyle(el.value)
  const textColor = readToken(style, '--screen-text', readToken(style, '--ink', '#18323b'))
  const mutedColor = readToken(style, '--screen-muted', readToken(style, '--muted', '#52666e'))
  const borderColor = readToken(style, '--panel-line', readToken(style, '--line', '#dfe8e8'))
  const seriesColors = [
    readToken(style, '--screen-teal', readToken(style, '--teal', '#168779')),
    readToken(style, '--blue', '#3b73a6'),
    readToken(style, '--amber', '#a96c12'),
    readToken(style, '--red', '#bb4943'),
    readToken(style, '--success', '#28795d')
  ]
  const source = props.option || {}
  const defaults = {
    backgroundColor: 'transparent',
    color: seriesColors,
    textStyle: { color: mutedColor, fontFamily: 'Microsoft YaHei, sans-serif', fontSize: 12 },
    animationDuration: 520,
    animationEasing: 'cubicOut',
    tooltip: {
      backgroundColor: readToken(style, '--card', '#ffffff'),
      borderColor,
      textStyle: { color: textColor },
      extraCssText: 'border-radius:10px;box-shadow:0 10px 26px rgba(24,50,59,.16);padding:9px 11px;'
    }
  }
  chart.setOption({
    ...defaults,
    ...source,
    textStyle: { ...defaults.textStyle, ...(source.textStyle || {}) },
    tooltip: {
      ...defaults.tooltip,
      ...(source.tooltip || {}),
      textStyle: { ...defaults.tooltip.textStyle, ...(source.tooltip?.textStyle || {}) }
    }
  }, true)
}

function resize() {
  chart?.resize()
}

onMounted(async () => {
  await nextTick()
  render()
  window.addEventListener('resize', resize)
  if (window.ResizeObserver && el.value) {
    resizeObserver = new window.ResizeObserver(resize)
    resizeObserver.observe(el.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  resizeObserver?.disconnect()
  resizeObserver = null
  chart?.dispose()
  chart = null
})

watch(() => props.option, render, { deep: true })
</script>

<style scoped>
.echart {
  width: 100%;
  min-height: 160px;
}
</style>
