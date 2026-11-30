<template>
  <div class="workbench">
    <header class="wb-head">
      <div>
        <div class="eyebrow">TODAY · {{ todayText }}</div>
        <h1>今日工作台</h1>
        <p>
          {{ data.userName || '当前用户' }} · {{ data.roleLabel || '—' }}，下面只显示你这个角色需要推进的任务模块。
        </p>
      </div>
      <div class="wb-actions">
        <el-button v-if="can('dashboard:view')" @click="router.push('/dashboard')">
          <el-icon><DataLine /></el-icon> 监管大屏
        </el-button>
        <el-button :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
      </div>
    </header>

    <el-skeleton v-if="loading && !data.modules" :rows="8" animated />

    <template v-else>
      <div v-if="nextModule" v-reveal class="next-banner">
        <span class="banner-kicker">建议先处理</span>
        <b>{{ nextModule.title }}</b>
        <span class="banner-count"><CountUp :value="nextModule.count" /> {{ unitOf(nextModule) }}</span>
        <span class="banner-desc">{{ nextModule.desc }}</span>
        <el-button type="primary" size="small" @click="go(nextModule.path)">
          {{ nextModule.actionLabel }}
          <el-icon><ArrowRight /></el-icon>
        </el-button>
      </div>

      <section v-if="data.role !== 'inspector'" v-reveal="{ delay: 70 }" class="pipeline">
        <div
          v-for="(step, index) in data.pipeline"
          :key="step.key"
          v-spotlight
          v-reveal="{ delay: 110 + index * 32 }"
          class="pipe-step"
          :class="step.tone"
          @click="go(step.path)"
        >
          <div class="pipe-top">
            <span class="pipe-index">{{ index + 1 }}</span>
            <span class="pipe-label">{{ step.label }}</span>
          </div>
          <div class="pipe-count"><CountUp :value="step.count" /></div>
          <div class="pipe-hint">{{ step.hint }}</div>
        </div>
      </section>

      <section v-reveal="{ delay: 110 }" class="kpis">
        <div v-for="(kpi, index) in data.kpis" :key="kpi.label" v-spotlight v-reveal="{ delay: 140 + index * 40 }" class="kpi" :class="kpi.tone">
          <div class="kpi-label">{{ kpi.label }}</div>
          <div class="kpi-value"><CountUp :value="kpi.value" /> <span>{{ kpi.unit }}</span></div>
          <div class="kpi-hint">{{ kpi.hint }}</div>
        </div>
      </section>

      <section v-reveal="{ delay: 180 }" class="module-grid">
        <div v-for="(mod, index) in data.modules" :key="mod.key" v-spotlight v-reveal="{ delay: 200 + index * 55 }" class="module-card">
          <div class="module-head">
            <div>
              <h3>{{ mod.title }}</h3>
              <p>{{ mod.desc }}</p>
            </div>
            <span class="module-count" :class="{ empty: !mod.count }"><CountUp :value="mod.count" /></span>
          </div>

          <div v-if="mod.items.length" class="module-list">
            <button
              v-for="item in mod.items"
              :key="item.id"
              type="button"
              class="module-item"
              @click="go(item.path)"
            >
              <span class="item-main">
                <b>{{ item.title }}</b>
                <em>{{ item.subtitle }}</em>
              </span>
              <span class="item-side">
                <el-tag size="small" effect="plain" :type="tagType(item.tagTone)">{{ item.tag }}</el-tag>
                <em>{{ item.meta }}</em>
              </span>
            </button>
          </div>
          <div v-else class="module-empty">当前没有待处理事项</div>

          <div class="module-foot">
            <el-button link type="primary" @click="go(mod.path)">
              {{ mod.actionLabel }}
              <el-icon><ArrowRight /></el-icon>
            </el-button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, DataLine, Refresh } from '@element-plus/icons-vue'
import api from '../api'
import CountUp from '../components/CountUp.vue'
import { can } from '../store'

const router = useRouter()
const loading = ref(false)
const data = ref({ pipeline: [], kpis: [], modules: [] })

const todayText = computed(() => {
  const date = data.value.date ? new Date(`${data.value.date}T00:00:00`) : new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  return `${date.getFullYear()} / ${String(date.getMonth() + 1).padStart(2, '0')} / ${String(date.getDate()).padStart(2, '0')} 周${week}`
})

const nextModule = computed(() =>
  (data.value.modules || []).find((mod) => Number(mod.count) > 0) || null
)

function unitOf(mod) {
  const units = {
    'high-risk': '家',
    'review-events': '件',
    'pending-tasks': '件',
    'feedback-tasks': '件',
    'overdue-tasks': '件',
    'mobile-new': '件',
    'mobile-doing': '件',
    'mobile-feedback': '件',
    'collect-issues': '个',
    'dispatch-issues': '个',
    'quality-issues': '条',
    'ai-pending': '条'
  }
  return units[mod.key] || '项'
}

function tagType(tone) {
  return { red: 'danger', amber: 'warning', navy: 'primary', teal: 'success' }[tone] || 'info'
}

function go(path) {
  if (path) router.push(path)
}

async function load() {
  loading.value = true
  try {
    const { data: payload } = await api.get('/workbench')
    data.value = payload
  } catch (error) {
    ElMessage.error('工作台数据加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.workbench { display: flex; flex-direction: column; gap: 16px; }
.wb-head {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 18px 20px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background:
    radial-gradient(760px 220px at 0% -30%, rgba(22, 135, 121, 0.1), transparent 62%),
    linear-gradient(120deg, #ffffff, #fbfdfd 70%);
  box-shadow: var(--shadow);
}
.wb-head::after {
  content: "";
  position: absolute;
  right: -70px;
  top: -130px;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(47, 227, 200, 0.16), transparent 66%);
  animation: wb-orb 16s ease-in-out infinite;
  pointer-events: none;
}
.wb-head > * { position: relative; z-index: 1; }
@keyframes wb-orb {
  0%, 100% { transform: translate3d(0, 0, 0); }
  50% { transform: translate3d(-18px, 22px, 0); }
}
.eyebrow { font-size: 11.5px; letter-spacing: 1.2px; color: #7d8da2; }
.wb-head h1 { margin: 4px 0 6px; font-size: 25px; color: var(--ink); letter-spacing: 0.3px; }
.wb-head p { margin: 0; font-size: 13px; color: var(--muted); }
.wb-actions { display: flex; gap: 8px; }

.next-banner {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 13px 16px; border: 1px solid #f0ddb8; border-radius: 12px;
  background: linear-gradient(90deg, #fffaf0, #fff); color: #7a5b16;
}
.banner-kicker { font-size: 11px; font-weight: 700; letter-spacing: 0.8px; padding: 3px 8px; border-radius: 6px; background: #fdf0d5; color: #9a6a12; }
.next-banner b { font-size: 15px; color: #5e4210; }
.banner-count { font-size: 13px; font-weight: 700; color: #9a6a12; }
.banner-desc { font-size: 12px; color: #8a6c3c; flex: 1; min-width: 180px; }

.pipeline { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 7px; }
.pipe-step {
  position: relative; padding: 11px 12px; border-radius: 11px; background: #fff;
  border: 1px solid var(--line); cursor: pointer; transition: transform 0.15s ease, box-shadow 0.15s ease;
  min-width: 0;
}
.pipe-step::before {
  content: "";
  position: absolute;
  left: 12px;
  right: 12px;
  top: 0;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background: #d7e3ea;
  opacity: 0.9;
}
.pipe-step:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(21, 52, 74, 0.1); }
.pipe-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.pipe-index {
  width: 18px; height: 18px; flex: 0 0 18px; border-radius: 50%; display: inline-flex;
  align-items: center; justify-content: center; font-size: 10px; font-weight: 700;
  background: #eef3f7; color: #6b7f92;
}
.pipe-label { font-size: 11.5px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pipe-count { margin-top: 7px; font-size: 24px; font-weight: 800; color: var(--ink); line-height: 1.05; font-variant-numeric: tabular-nums; }
.pipe-hint { margin-top: 3px; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pipe-step.ok { border-color: #d6ece4; background: #f7fdfa; }
.pipe-step.ok::before { background: #7fcaae; }
.pipe-step.ok .pipe-count { color: #1f7a5c; }
.pipe-step.warn { border-color: #f3e3bf; background: #fffdf7; }
.pipe-step.warn::before { background: #e3c37e; }
.pipe-step.warn .pipe-count { color: #a87512; }
.pipe-step.alert { border-color: #f1d3cf; background: #fff9f8; }
.pipe-step.alert::before { background: #e6a39d; }
.pipe-step.alert .pipe-count { color: #b2413a; }
.pipe-step.idle::before { background: #dbe5eb; }
.pipe-step.idle .pipe-count { color: #7d8da2; }

.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.kpi { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
.kpi-label { font-size: 11.5px; color: var(--muted); }
.kpi-value { margin-top: 6px; font-size: 27px; font-weight: 800; color: var(--ink); line-height: 1.05; font-variant-numeric: tabular-nums; }
.kpi-value span { font-size: 11px; font-weight: 500; color: var(--muted); }
.kpi-hint { margin-top: 4px; font-size: 10.5px; color: var(--muted); }
.kpi.red .kpi-value { color: #b2413a; }
.kpi.amber .kpi-value { color: #a87512; }
.kpi.teal .kpi-value { color: #168779; }
.kpi.navy .kpi-value { color: #2f5f8a; }

.module-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.module-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 16px 17px; display: flex; flex-direction: column; }
.module-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.module-head h3 { margin: 0; font-size: 15px; color: var(--ink); }
.module-head p { margin: 4px 0 0; font-size: 11.5px; color: var(--muted); line-height: 1.6; }
.module-count { flex: 0 0 auto; min-width: 32px; height: 27px; padding: 0 9px; border-radius: 8px; background: #fdf0d5; color: #9a6a12; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; }
.module-count.empty { background: #eef3f7; color: #8a99ad; }
.module-list { margin-top: 11px; display: flex; flex-direction: column; }
.module-item {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 10px 0; border: none; border-top: 1px dashed #eef3f6; background: none;
  text-align: left; cursor: pointer; font: inherit;
}
.module-item:first-child { border-top: none; }
.module-item:hover .item-main b { color: #168779; }
.item-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.item-main b { font-size: 13px; color: var(--ink); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
.item-main em { font-style: normal; font-size: 11px; color: var(--muted); }
.item-side { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex: 0 0 auto; max-width: 190px; }
.item-side em { font-style: normal; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.module-empty { margin-top: 12px; padding: 18px 0; text-align: center; font-size: 12px; color: var(--muted); background: #fafcfd; border-radius: 8px; }
.module-foot { margin-top: auto; padding-top: 10px; display: flex; justify-content: flex-end; }

.next-banner { position: relative; overflow: hidden; }
.next-banner::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 38%;
  left: -45%;
  background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.65), transparent);
  transform: skewX(-18deg);
  animation: banner-sheen 7s var(--ease-out) infinite;
  pointer-events: none;
}
@keyframes banner-sheen {
  0%, 62% { left: -45%; }
  88%, 100% { left: 118%; }
}
.pipe-step, .kpi, .module-card { transition: transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), border-color var(--motion-base) ease; }
.kpi:hover, .module-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-raised); }
.pipe-step:hover { box-shadow: 0 10px 22px rgba(21, 52, 74, 0.1); }

@media (max-width: 1280px) {
  .pipeline { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .kpis, .module-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pipeline { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .item-main b { max-width: 180px; }
}
@media (max-width: 600px) {
  .kpis, .module-grid, .pipeline { grid-template-columns: 1fr; }
  .wb-actions { width: 100%; }
  .item-main b { max-width: 150px; }
}
</style>
