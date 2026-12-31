<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">合规审计日志</h1>
        <p class="page-sub">
          全链路追溯登录认证、事件批量研判、核查任务督办、法规修订、异常仿真及系统权限变更，支撑执法留痕与合规复核。
        </p>
      </div>
      <div class="page-actions">
        <el-button @click="load">
          <el-icon><Refresh /></el-icon> 刷新
        </el-button>
        <el-button type="primary" @click="exportCsv">
          <el-icon><Download /></el-icon> 导出审计日志 CSV
        </el-button>
      </div>
    </div>

    <div class="page-kpis">
      <div class="page-kpi">
        <div class="page-kpi-icon"><el-icon><Tickets /></el-icon></div>
        <div class="page-kpi-copy">
          <span>审计记录总数</span>
          <b>{{ data.allTotal }}<small>条</small></b>
          <em>最近 500 条持久化落盘保存</em>
        </div>
      </div>
      <div class="page-kpi tone-blue">
        <div class="page-kpi-icon"><el-icon><User /></el-icon></div>
        <div class="page-kpi-copy">
          <span>活跃操作人员</span>
          <b>{{ data.operators.length }}<small>人</small></b>
          <em>覆盖当前系统全部留痕角色</em>
        </div>
      </div>
      <div class="page-kpi tone-green">
        <div class="page-kpi-icon"><el-icon><Operation /></el-icon></div>
        <div class="page-kpi-copy">
          <span>涉及业务对象</span>
          <b>{{ data.byType.length }}<small>类</small></b>
          <em>{{ topTypeText }}</em>
        </div>
      </div>
      <div class="page-kpi tone-navy">
        <div class="page-kpi-icon"><el-icon><Clock /></el-icon></div>
        <div class="page-kpi-copy">
          <span>最近落盘同步</span>
          <b style="font-size: 16px">{{ data.lastSavedAt ? data.lastSavedAt.slice(5) : '实时' }}</b>
          <em>原子写入本地状态文件</em>
        </div>
      </div>
    </div>

    <div class="audit-top-grid">
      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 近 7 日审计活动趋势</h3>
        </div>
        <EChart :option="trendOption" height="220px" />
      </section>

      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 按业务对象分布</h3>
        </div>
        <div class="type-bars">
          <div v-for="item in data.byType.slice(0, 7)" :key="item.type" class="type-bar-row">
            <span class="type-name">{{ typeLabel(item.type) }}</span>
            <div class="type-track">
              <div class="type-fill" :style="{ width: `${Math.max(8, Math.round((item.count / maxTypeCount) * 100))}%` }"></div>
            </div>
            <b class="type-count mono">{{ item.count }}</b>
          </div>
          <el-empty v-if="!data.byType.length" description="暂无分布数据" :image-size="60" />
        </div>
      </section>
    </div>

    <div class="card card-pad" style="margin-top: 16px">
      <div class="filter-bar">
        <el-input
          v-model="filters.keyword"
          placeholder="搜索动作、对象编号、操作人或详情"
          clearable
          style="width: 280px"
          @keyup.enter="load"
          @clear="load"
        />
        <el-select v-model="filters.targetType" placeholder="全部对象类型" clearable @change="load">
          <el-option v-for="t in data.byType" :key="t.type" :label="`${typeLabel(t.type)} (${t.count})`" :value="t.type" />
        </el-select>
        <el-select v-model="filters.operator" placeholder="全部操作人" clearable @change="load">
          <el-option v-for="op in data.operators" :key="op" :label="op" :value="op" />
        </el-select>
        <el-button type="primary" plain @click="load">筛选</el-button>
        <el-button @click="resetFilters">重置</el-button>
        <span class="grow"></span>
        <span class="tiny muted">命中 {{ data.total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="data.items" size="small">
        <el-table-column prop="createdAt" label="时间" width="168" />
        <el-table-column prop="operator" label="操作人" width="110" />
        <el-table-column label="业务对象" width="120">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ typeLabel(row.targetType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="action" label="动作编码" width="190">
          <template #default="{ row }">
            <span class="mono action-code">{{ row.action }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="targetId" label="对象标识" width="150">
          <template #default="{ row }">
            <span class="mono tiny muted">{{ row.targetId }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="detail" label="操作详情" min-width="260" show-overflow-tooltip />
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { Clock, Download, Operation, Refresh, Tickets, User } from '@element-plus/icons-vue'
import api from '../api'
import EChart from '../components/EChart.vue'
import { downloadCsv } from '../utils/exportCsv'

const loading = ref(false)
const data = reactive({
  items: [],
  total: 0,
  allTotal: 0,
  byType: [],
  operators: [],
  dailyTrend: [],
  lastSavedAt: ''
})

const filters = reactive({
  keyword: '',
  targetType: '',
  operator: ''
})

const typeMap = {
  AUTH: '账号登录',
  EVENT: '异常事件',
  CLUE: '研判线索',
  TASK: '核查任务',
  ENTERPRISE: '企业台账',
  RULE: '研判规则',
  REGULATION: '法规标准',
  SIMULATOR: '异常仿真',
  REPORT: '核查报告',
  QUALITY: '数据质量',
  COLLECT: '采集批次',
  DATAHUB: '数据共享',
  SETTINGS: '系统配置',
  SYSTEM: '系统维护'
}

function typeLabel(type) {
  return typeMap[type] || type || '其他'
}

const maxTypeCount = computed(() => Math.max(1, ...data.byType.map((i) => i.count)))
const topTypeText = computed(() => {
  if (!data.byType.length) return '暂无留痕'
  const top = data.byType[0]
  return `最多：${typeLabel(top.type)}（${top.count} 条）`
})

const trendOption = computed(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 36, right: 16, top: 18, bottom: 26 },
  xAxis: {
    type: 'category',
    data: data.dailyTrend.map((d) => d.date.slice(5)),
    axisLine: { lineStyle: { color: '#d5e2e2' } },
    axisLabel: { color: '#52666e', fontSize: 11 }
  },
  yAxis: {
    type: 'value',
    minInterval: 1,
    splitLine: { lineStyle: { color: '#eef3f3', type: 'dashed' } },
    axisLabel: { color: '#52666e', fontSize: 11 }
  },
  series: [
    {
      name: '操作次数',
      type: 'bar',
      barMaxWidth: 32,
      itemStyle: {
        color: '#168779',
        borderRadius: [6, 6, 0, 0]
      },
      data: data.dailyTrend.map((d) => d.count)
    }
  ]
}))

async function load() {
  loading.value = true
  try {
    const { data: res } = await api.get('/audit-logs', {
      params: {
        keyword: filters.keyword || undefined,
        targetType: filters.targetType || undefined,
        operator: filters.operator || undefined,
        limit: 200
      }
    })
    Object.assign(data, {
      items: res.items || [],
      total: res.total || 0,
      allTotal: res.allTotal || 0,
      byType: res.byType || [],
      operators: res.operators || [],
      dailyTrend: res.dailyTrend || [],
      lastSavedAt: res.lastSavedAt || ''
    })
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.keyword = ''
  filters.targetType = ''
  filters.operator = ''
  load()
}

function exportCsv() {
  downloadCsv(
    `合规审计日志-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { label: '时间', key: 'createdAt' },
      { label: '操作人', key: 'operator' },
      { label: '业务对象', get: (r) => typeLabel(r.targetType) },
      { label: '动作编码', key: 'action' },
      { label: '对象标识', key: 'targetId' },
      { label: '详情', key: 'detail' }
    ],
    data.items
  )
}

onMounted(load)
</script>

<style scoped>
.audit-top-grid {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 16px;
}

.type-bars {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding-top: 4px;
}

.type-bar-row {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr) 40px;
  align-items: center;
  gap: 10px;
}

.type-name {
  font-size: 12.5px;
  color: var(--ink-2);
}

.type-track {
  height: 8px;
  border-radius: 999px;
  background: #edf3f3;
  overflow: hidden;
}

.type-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #168779, #3b73a6);
}

.type-count {
  text-align: right;
  font-size: 12.5px;
  color: var(--ink);
}

.action-code {
  font-size: 12px;
  color: var(--teal-dark);
}

@media (max-width: 980px) {
  .audit-top-grid {
    grid-template-columns: 1fr;
  }
}
</style>
