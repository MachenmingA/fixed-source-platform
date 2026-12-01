<template>
  <div class="workbench">
    <header v-reveal class="command-hero">
      <div class="hero-grid" aria-hidden="true"></div>
      <div class="hero-orb" aria-hidden="true"></div>

      <div class="hero-main">
        <div class="hero-eyebrow"><span class="dot"></span> TODAY · {{ todayText }}</div>
        <h1>{{ greeting }}，{{ data.userName || '当前用户' }}</h1>
        <p class="hero-lead">{{ heroLead }}</p>

        <div class="hero-actions">
          <button v-if="nextModule" type="button" class="hero-primary" @click="go(nextModule.path)">
            开始处理：{{ nextModule.title }}
            <el-icon><ArrowRight /></el-icon>
          </button>
          <button v-if="can('dashboard:view')" type="button" class="hero-ghost" @click="router.push('/dashboard')">
            <el-icon><DataLine /></el-icon> 打开监管大屏
          </button>
          <button type="button" class="hero-ghost" :class="{ spinning: loading }" :disabled="loading" @click="load">
            <el-icon><Refresh /></el-icon> 刷新数据
          </button>
        </div>

        <div class="hero-metrics">
          <div v-for="kpi in data.kpis" :key="kpi.label" class="hero-metric" :class="kpi.tone">
            <span>{{ kpi.label }}</span>
            <b><CountUp :value="kpi.value" /><small>{{ kpi.unit }}</small></b>
            <em>{{ kpi.hint }}</em>
          </div>
        </div>
      </div>

      <aside v-if="nextModule" class="hero-focus">
        <div class="focus-top">
          <span class="focus-pill">建议先处理</span>
          <span class="focus-rank">NEXT</span>
        </div>
        <b class="focus-title">{{ nextModule.title }}</b>
        <div class="focus-count"><CountUp :value="nextModule.count" /><small>{{ unitOf(nextModule) }}</small></div>
        <p>{{ nextModule.desc }}</p>
        <button type="button" class="focus-action" @click="go(nextModule.path)">
          {{ nextModule.actionLabel }}
          <el-icon><ArrowRight /></el-icon>
        </button>
        <div class="focus-foot"><span class="dot"></span> 已按紧急程度自动排序</div>
      </aside>

      <aside v-else class="hero-focus calm">
        <span class="focus-pill">今日状态</span>
        <b class="focus-title">暂无紧急待办</b>
        <p>当前需要处理的事项已清空，可以查看流程运行态或打开监管大屏。</p>
        <div class="focus-foot"><span class="dot"></span> 系统运行正常</div>
      </aside>
    </header>

    <el-skeleton v-if="loading && !data.modules" :rows="8" animated />

    <template v-else>
      <section v-if="data.role !== 'inspector'" v-reveal="{ delay: 70 }" class="flow-block">
        <div class="section-head">
          <div>
            <span class="section-kicker">PIPELINE</span>
            <h2>全流程运行态</h2>
            <p>从数据采集到报告归档，点击任一环节直接进入处理。</p>
          </div>
          <span class="section-note">{{ data.pipeline.length }} 个环节</span>
        </div>

        <div class="pipeline">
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
        </div>
      </section>

      <section v-reveal="{ delay: 180 }" class="modules-block">
        <div class="section-head">
          <div>
            <span class="section-kicker">MY QUEUE</span>
            <h2>我的待办模块</h2>
            <p>只展示当前角色需要推进的事项，已按紧急程度排序。</p>
          </div>
          <span class="section-note">{{ data.modules.length }} 个模块</span>
        </div>

        <div class="module-grid">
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

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '凌晨好'
  if (hour < 11) return '早安'
  if (hour < 14) return '午安'
  if (hour < 18) return '下午好'
  return '晚上好'
})

function kpiValue(label) {
  const hit = (data.value.kpis || []).find((item) => (item.label || '').includes(label))
  return hit ? Number(hit.value || 0) : 0
}

const heroLead = computed(() => {
  const batches = kpiValue('今日批次')
  const failed = kpiValue('失败批次')
  const issues = kpiValue('质量问题')
  const overdue = kpiValue('超时任务')
  const parts = []
  if (batches) parts.push(`今日已运行 ${batches} 个采集批次`)
  if (failed) parts.push(`${failed} 个批次采集失败`)
  if (issues) parts.push(`${issues} 条数据质量问题待排查`)
  if (overdue) parts.push(`${overdue} 件任务已超时`)
  if (!parts.length) return '当前没有需要紧急处理的事项，可以先查看流程运行态，或进入监管大屏掌握全局。'
  return `${parts.join('，')}。系统已按紧急程度为你排好顺序。`
})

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
.workbench { display: flex; flex-direction: column; gap: 18px; }

.command-hero {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 28px;
  padding: 26px 28px 22px;
  border-radius: 20px;
  border: 1px solid rgba(47, 227, 200, 0.18);
  background:
    radial-gradient(900px 400px at 0% -30%, rgba(47, 227, 200, 0.22), transparent 62%),
    radial-gradient(620px 320px at 100% 120%, rgba(96, 165, 250, 0.16), transparent 62%),
    linear-gradient(120deg, #072a33 0%, #0d4049 55%, #0a343d 100%);
  box-shadow: 0 22px 54px rgba(8, 37, 45, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  color: #eafffd;
}
.hero-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  background-size: 42px 42px;
  mask-image: linear-gradient(90deg, #000, rgba(0, 0, 0, 0.45) 55%, transparent 88%);
  pointer-events: none;
}
.hero-orb {
  position: absolute;
  right: -90px;
  top: -140px;
  width: 380px;
  height: 380px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(47, 227, 200, 0.24), transparent 64%);
  animation: wb-orb 18s ease-in-out infinite;
  pointer-events: none;
}
@keyframes wb-orb {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(-20px, 24px, 0) scale(1.06); }
}
.hero-main { position: relative; z-index: 1; min-width: 0; }
.hero-eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #8cebdf;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 10.5px;
  letter-spacing: 1.6px;
}
.hero-eyebrow .dot,
.focus-foot .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #2fe3c8;
  box-shadow: 0 0 0 4px rgba(47, 227, 200, 0.14), 0 0 12px rgba(47, 227, 200, 0.7);
  flex-shrink: 0;
}
.command-hero h1 {
  margin: 12px 0 9px;
  color: #f4fffe;
  font-size: 34px;
  line-height: 1.2;
  letter-spacing: 0.2px;
  font-weight: 700;
}
.hero-lead {
  max-width: 760px;
  margin: 0;
  color: #a9cccd;
  font-size: 13.5px;
  line-height: 1.8;
}
.hero-actions { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 18px; }
.hero-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 18px;
  border: 0;
  border-radius: 11px;
  background: linear-gradient(135deg, #63f5de, #14a99a);
  color: #04231f;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 12px 26px rgba(47, 227, 200, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.5);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.hero-primary:hover { transform: translateY(-1px); box-shadow: 0 16px 30px rgba(47, 227, 200, 0.32); }
.hero-ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 42px;
  padding: 0 15px;
  border: 1px solid rgba(173, 226, 222, 0.24);
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.055);
  color: #d4efed;
  font-size: 12.5px;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: all 0.18s ease;
}
.hero-ghost:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(47, 227, 200, 0.38); }
.hero-ghost:disabled { opacity: 0.65; cursor: default; }
.hero-ghost.spinning .el-icon { animation: wb-spin 0.9s linear infinite; }
@keyframes wb-spin { to { transform: rotate(360deg); } }

.hero-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid rgba(163, 214, 211, 0.14);
}
.hero-metric {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(163, 214, 211, 0.1);
}
.hero-metric span { display: block; color: #8fb4b6; font-size: 11px; }
.hero-metric b {
  display: block;
  margin-top: 4px;
  color: #f0fffe;
  font-size: 23px;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}
.hero-metric b small { margin-left: 3px; color: #8fb4b6; font-size: 10.5px; font-weight: 400; }
.hero-metric em { display: block; margin-top: 3px; color: #7fa5a7; font-size: 10px; font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero-metric.red b { color: #ff9b92; }
.hero-metric.amber b { color: #fbbf24; }
.hero-metric.teal b { color: #5df3dc; }
.hero-metric.navy b { color: #93c5fd; }

.hero-focus {
  position: relative;
  z-index: 1;
  align-self: stretch;
  display: flex;
  flex-direction: column;
  padding: 18px;
  border-radius: 16px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.11), rgba(255, 255, 255, 0.035));
  border: 1px solid rgba(173, 226, 222, 0.2);
  backdrop-filter: blur(14px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 18px 36px rgba(0, 0, 0, 0.12);
}
.focus-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.focus-pill {
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(251, 191, 36, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.28);
  color: #fbbf24;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
}
.focus-rank { color: #7fa5a7; font-family: "Cascadia Code", Consolas, monospace; font-size: 9px; letter-spacing: 2px; }
.focus-title { display: block; margin-top: 14px; color: #f2fffe; font-size: 19px; line-height: 1.35; }
.focus-count {
  margin-top: 10px;
  color: #2fe3c8;
  font-size: 44px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -2px;
  font-variant-numeric: tabular-nums;
}
.focus-count small { margin-left: 5px; color: #8fb4b6; font-size: 12px; font-weight: 400; letter-spacing: 0; }
.hero-focus p { flex: 1; margin: 10px 0 0; color: #a9cccd; font-size: 11.5px; line-height: 1.75; }
.focus-action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 38px;
  margin-top: 14px;
  border: 0;
  border-radius: 9px;
  background: linear-gradient(135deg, #63f5de, #14a99a);
  color: #04231f;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 22px rgba(47, 227, 200, 0.2);
}
.focus-foot { display: flex; align-items: center; gap: 7px; margin-top: 10px; color: #7fa5a7; font-size: 9.5px; }
.hero-focus.calm { justify-content: center; }

.flow-block,
.modules-block { display: flex; flex-direction: column; gap: 12px; }
.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 2px 0;
}
.section-kicker {
  display: block;
  color: #7d8da2;
  font-family: "Cascadia Code", Consolas, monospace;
  font-size: 9.5px;
  letter-spacing: 1.7px;
}
.section-head h2 { margin: 4px 0 0; color: var(--ink); font-size: 17px; letter-spacing: 0.2px; }
.section-head p { margin: 5px 0 0; color: var(--muted); font-size: 12px; }
.section-note {
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.pipeline { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
.pipe-step {
  position: relative; padding: 12px 12px 11px; border-radius: 13px;
  background: linear-gradient(165deg, #ffffff, #f9fcfc);
  border: 1px solid var(--line); cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
  box-shadow: 0 2px 10px rgba(24, 50, 59, 0.035);
  min-width: 0;
}
.pipe-step::before {
  content: "";
  position: absolute;
  left: 12px;
  right: 12px;
  top: 0;
  height: 3px;
  border-radius: 0 0 3px 3px;
  background: #d7e3ea;
  opacity: 0.9;
}
.pipe-step:hover { transform: translateY(-3px); box-shadow: 0 14px 28px rgba(21, 52, 74, 0.12); border-color: #cfe2e2; }
.pipe-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.pipe-index {
  width: 18px; height: 18px; flex: 0 0 18px; border-radius: 50%; display: inline-flex;
  align-items: center; justify-content: center; font-size: 10px; font-weight: 700;
  background: #eef3f7; color: #6b7f92;
}
.pipe-label { font-size: 11.5px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pipe-count { margin-top: 8px; font-size: 25px; font-weight: 800; color: var(--ink); line-height: 1.05; font-variant-numeric: tabular-nums; }
.pipe-hint { margin-top: 3px; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pipe-step.ok { border-color: #d2ebe2; background: linear-gradient(165deg, #ffffff, #f4fcf8); }
.pipe-step.ok::before { background: linear-gradient(90deg, #7fcaae, #2f9d78); }
.pipe-step.ok .pipe-count { color: #1f7a5c; }
.pipe-step.warn { border-color: #f0e1bf; background: linear-gradient(165deg, #ffffff, #fffdf6); }
.pipe-step.warn::before { background: linear-gradient(90deg, #e3c37e, #c79124); }
.pipe-step.warn .pipe-count { color: #a87512; }
.pipe-step.alert { border-color: #efd0cc; background: linear-gradient(165deg, #ffffff, #fff8f7); }
.pipe-step.alert::before { background: linear-gradient(90deg, #e6a39d, #c4574e); }
.pipe-step.alert .pipe-count { color: #b2413a; }
.pipe-step.idle::before { background: #dbe5eb; }
.pipe-step.idle .pipe-count { color: #7d8da2; }

.module-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.module-card {
  position: relative;
  overflow: hidden;
  background: linear-gradient(170deg, #ffffff, #fbfdfd);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 18px 19px;
  display: flex;
  flex-direction: column;
  box-shadow: 0 3px 14px rgba(24, 50, 59, 0.045);
}
.module-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 3px;
  background: linear-gradient(90deg, #2fe3c8, #168779 38%, transparent 88%);
  opacity: 0.8;
}
.module-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.module-head h3 { margin: 0; font-size: 15.5px; color: var(--ink); }
.module-head p { margin: 4px 0 0; font-size: 11.5px; color: var(--muted); line-height: 1.6; }
.module-count {
  flex: 0 0 auto;
  min-width: 34px;
  height: 29px;
  padding: 0 10px;
  border-radius: 9px;
  background: linear-gradient(135deg, #fdf3dc, #f8e7bf);
  color: #96600d;
  font-size: 14px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7);
}
.module-count.empty { background: #eef3f7; color: #8a99ad; box-shadow: none; }
.module-list { margin-top: 12px; display: flex; flex-direction: column; }
.module-item {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin: 0 -8px; padding: 10px 8px;
  border: none; border-top: 1px dashed #eef3f6; border-radius: 8px; background: none;
  text-align: left; cursor: pointer; font: inherit;
  transition: background 0.16s ease;
}
.module-item:first-child { border-top: none; }
.module-item:hover { background: #f5fbfa; }
.module-item:hover .item-main b { color: #168779; }
.item-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.item-main b { font-size: 13.5px; color: var(--ink); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
.item-main em { font-style: normal; font-size: 11px; color: var(--muted); }
.item-side { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex: 0 0 auto; max-width: 190px; }
.item-side em { font-style: normal; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.module-empty { margin-top: 12px; padding: 20px 0; text-align: center; font-size: 12px; color: var(--muted); background: #f7fafb; border-radius: 10px; border: 1px dashed #e6eef0; }
.module-foot { margin-top: auto; padding-top: 10px; display: flex; justify-content: flex-end; }

.pipe-step, .module-card { transition: transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out), border-color var(--motion-base) ease; }
.module-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-raised); }

@media (max-width: 1280px) {
  .pipeline { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .command-hero { grid-template-columns: minmax(0, 1fr) 300px; gap: 22px; padding: 24px 24px 20px; }
  .command-hero h1 { font-size: 30px; }
}
@media (max-width: 980px) {
  .command-hero { grid-template-columns: 1fr; gap: 20px; }
  .hero-focus { min-height: 200px; }
  .hero-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .module-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pipeline { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .item-main b { max-width: 180px; }
}
@media (max-width: 600px) {
  .module-grid, .pipeline { grid-template-columns: 1fr; }
  .command-hero { padding: 20px 18px 18px; border-radius: 16px; }
  .command-hero h1 { font-size: 26px; }
  .hero-actions { width: 100%; }
  .hero-primary, .hero-ghost { flex: 1; justify-content: center; }
  .section-head { align-items: flex-start; flex-direction: column; gap: 8px; }
  .item-main b { max-width: 150px; }
}
</style>
