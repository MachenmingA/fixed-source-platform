<template>
  <div class="workbench">
    <header class="wb-head">
      <div class="wb-head-main">
        <div class="wb-date">{{ todayText }}</div>
        <h1>{{ greeting }}，{{ data.userName || '当前用户' }}</h1>
        <p>{{ heroLead }}</p>
      </div>
      <div class="wb-head-actions">
        <el-button v-if="nextModule" type="primary" @click="go(nextModule.path)">
          立即处理：{{ nextModule.title }}
          <el-icon class="el-icon--right"><ArrowRight /></el-icon>
        </el-button>
        <el-button v-if="can('dashboard:view')" @click="router.push('/dashboard')">
          <el-icon><DataLine /></el-icon> 监管大屏
        </el-button>
        <el-button v-if="can('testdata:view')" @click="router.push('/simulator')">
          <el-icon><MagicStick /></el-icon> 异常仿真
        </el-button>
        <el-button v-if="can('rule:view')" @click="router.push('/regulations')">
          <el-icon><Reading /></el-icon> 法规标准库
        </el-button>
        <el-button :loading="loading" @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
      </div>
    </header>

    <el-skeleton v-if="loading && !data.modules" :rows="8" animated />

    <template v-else>
      <section class="wb-kpi-grid">
        <div v-for="kpi in data.kpis" :key="kpi.label" class="wb-kpi-card" :class="kpi.tone">
          <div class="wb-kpi-label">{{ kpi.label }}</div>
          <div class="wb-kpi-value">
            <CountUp :value="kpi.value" />
            <span v-if="kpi.unit" class="wb-kpi-unit">{{ kpi.unit }}</span>
          </div>
          <div class="wb-kpi-hint">{{ kpi.hint }}</div>
        </div>
      </section>

      <section v-if="data.role !== 'inspector' && data.pipeline.length" class="wb-section">
        <div class="wb-section-head">
          <div>
            <h2>业务流转状态</h2>
            <p>点击任一环节直接进入对应工作台</p>
          </div>
        </div>
        <div class="pipeline-strip">
          <button
            v-for="(step, index) in data.pipeline"
            :key="step.key"
            type="button"
            class="pipe-cell"
            :class="step.tone"
            @click="go(step.path)"
          >
            <div class="pipe-cell-top">
              <span class="pipe-num">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="pipe-name">{{ step.label }}</span>
            </div>
            <div class="pipe-val"><CountUp :value="step.count" /></div>
            <div class="pipe-sub">{{ step.hint }}</div>
          </button>
        </div>
      </section>

      <section class="wb-section">
        <div class="wb-section-head">
          <div>
            <h2>今日优先待办</h2>
            <p>已按当前角色权限与紧急程度自动排序</p>
          </div>
          <span class="wb-section-meta">共 {{ totalPendingCount }} 项待推进</span>
        </div>

        <div class="module-grid">
          <div v-for="mod in data.modules" :key="mod.key" class="module-card">
            <div class="module-head">
              <div>
                <h3>{{ mod.title }}</h3>
                <p>{{ mod.desc }}</p>
              </div>
              <span class="module-count" :class="{ empty: !mod.count }">
                <CountUp :value="mod.count" /> {{ unitOf(mod) }}
              </span>
            </div>

            <div v-if="mod.items.length" class="module-list">
              <button
                v-for="item in mod.items"
                :key="item.id"
                type="button"
                class="module-item"
                @click="go(item.path)"
              >
                <div class="item-main">
                  <b>{{ item.title }}</b>
                  <span>{{ item.subtitle }}</span>
                </div>
                <div class="item-side">
                  <el-tag size="small" effect="plain" :type="tagType(item.tagTone)">{{ item.tag }}</el-tag>
                  <span class="item-meta">{{ item.meta }}</span>
                </div>
              </button>
            </div>
            <div v-else class="module-empty">当前没有待处理事项</div>

            <div class="module-foot">
              <el-button link type="primary" @click="go(mod.path)">
                {{ mod.actionLabel }}
                <el-icon class="el-icon--right"><ArrowRight /></el-icon>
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
import { ArrowRight, DataLine, MagicStick, Reading, Refresh } from '@element-plus/icons-vue'
import api from '../api'
import CountUp from '../components/CountUp.vue'
import { can } from '../store'

const router = useRouter()
const loading = ref(false)
const data = ref({ pipeline: [], kpis: [], modules: [] })

const todayText = computed(() => {
  const date = data.value.date ? new Date(`${data.value.date}T00:00:00`) : new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 · 星期${week}`
})

const nextModule = computed(() =>
  (data.value.modules || []).find((mod) => Number(mod.count) > 0) || null
)

const totalPendingCount = computed(() =>
  (data.value.modules || []).reduce((sum, mod) => sum + Number(mod.count || 0), 0)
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
  if (failed) parts.push(`${failed} 个批次异常`)
  if (issues) parts.push(`${issues} 条数据质量问题待排查`)
  if (overdue) parts.push(`${overdue} 件核查任务已超时`)
  if (!parts.length) return '当前没有紧急积压事项，可直接查看业务流转状态或进入监管大屏。'
  return `${parts.join('，')}。`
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
  } catch {
    ElMessage.error('工作台数据加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.workbench {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.wb-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
}

.wb-date {
  font-size: 12.5px;
  color: var(--muted);
  font-weight: 500;
}

.wb-head h1 {
  margin: 6px 0 4px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ink);
}

.wb-head p {
  margin: 0;
  font-size: 13.5px;
  color: var(--muted);
}

.wb-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.wb-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.wb-kpi-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px 18px;
}

.wb-kpi-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--muted);
}

.wb-kpi-value {
  margin-top: 8px;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.wb-kpi-unit {
  margin-left: 4px;
  font-size: 13px;
  font-weight: 500;
  color: var(--muted);
}

.wb-kpi-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wb-kpi-card.red .wb-kpi-value { color: #dc2626; }
.wb-kpi-card.amber .wb-kpi-value { color: #b45309; }
.wb-kpi-card.teal .wb-kpi-value { color: #0f766e; }
.wb-kpi-card.navy .wb-kpi-value { color: #1d4ed8; }

.wb-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.wb-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.wb-section-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.wb-section-head p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}

.wb-section-meta {
  font-size: 13px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.pipeline-strip {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}

.pipe-cell {
  padding: 14px 14px 13px;
  border: none;
  border-right: 1px solid var(--line-soft);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s ease;
  min-width: 0;
}

.pipe-cell:last-child { border-right: none; }
.pipe-cell:hover { background: #f8fafc; }

.pipe-cell-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pipe-num {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
  color: #94a3b8;
}

.pipe-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pipe-val {
  margin-top: 8px;
  font-size: 22px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.pipe-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pipe-cell.ok .pipe-val { color: #059669; }
.pipe-cell.warn .pipe-val { color: #b45309; }
.pipe-cell.alert .pipe-val { color: #dc2626; }
.pipe-cell.idle .pipe-val { color: #94a3b8; }

.module-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.module-card {
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
}

.module-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line-soft);
}

.module-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--ink);
}

.module-head p {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.module-count {
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--teal-dark);
  background: var(--teal-soft);
  padding: 3px 10px;
  border-radius: 6px;
  font-variant-numeric: tabular-nums;
}

.module-count.empty {
  background: #f1f5f9;
  color: #64748b;
}

.module-list {
  display: flex;
  flex-direction: column;
}

.module-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 6px;
  margin: 0 -6px;
  border: none;
  border-bottom: 1px solid var(--line-soft);
  border-radius: 6px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;
}

.module-item:last-child { border-bottom: none; }
.module-item:hover { background: #f8fafc; }
.module-item:hover .item-main b { color: var(--teal); }

.item-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.item-main b {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-main span {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

.item-meta {
  font-size: 12px;
  color: var(--muted);
}

.module-empty {
  padding: 24px 0;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.module-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 1280px) {
  .pipeline-strip { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .pipe-cell { border-bottom: 1px solid var(--line-soft); }
}

@media (max-width: 960px) {
  .wb-head { flex-direction: column; align-items: flex-start; }
  .wb-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .module-grid { grid-template-columns: 1fr; }
}

@media (max-width: 600px) {
  .pipeline-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
