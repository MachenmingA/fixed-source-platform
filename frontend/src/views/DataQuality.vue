<template>
  <div class="page" v-loading="loading">
    <div class="page-head">
      <div>
        <h1 class="page-title">数据质量</h1>
        <p class="page-sub">采集缺失、异常数据留痕与点位质量分布；异常数据不静默丢弃</p>
      </div>
      <div class="page-actions">
        <router-link to="/collect"><el-button><el-icon><Download /></el-icon> 采集批次</el-button></router-link>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="card card-pad">
      <div class="filter-bar" style="margin-bottom:0">
        <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          start-placeholder="开始日期" end-placeholder="结束日期" :clearable="false" style="width:260px" @change="load" />
        <el-select v-model="filters.severity" placeholder="全部级别" clearable>
          <el-option label="ERROR" value="ERROR" />
          <el-option label="WARN" value="WARN" />
        </el-select>
        <el-select v-model="filters.issueType" placeholder="全部类型" clearable>
          <el-option label="数据缺失" value="MISSING" />
        </el-select>
        <el-button type="primary" @click="load">查询</el-button>
        <div class="grow"></div>
        <span class="tiny muted">按日期范围统计</span>
      </div>
    </div>

    <div class="stat-grid" style="margin-top:18px">
      <div class="stat-card"><div class="stat-label">质量问题<HelpTip text="当前日期范围内记录的数据质量问题总条数，每条对应某点位、某污染物、某天的一类问题。" /></div><div class="stat-value">{{ summary.total || 0 }}<small>条</small></div><div class="stat-hint">全部问题记录</div></div>
      <div class="stat-card"><div class="stat-label">ERROR<HelpTip text="严重级别：单日缺失 6 小时及以上，该日数据通常不足以直接用于执法。" /></div><div class="stat-value" style="color:#dc2626">{{ summary.error || 0 }}<small>条</small></div><div class="stat-hint">缺失 ≥ 6 小时</div></div>
      <div class="stat-card"><div class="stat-label">WARN<HelpTip text="警告级别：单日缺失 1—5 小时，需结合完整率判断数据是否可用于分析。" /></div><div class="stat-value" style="color:#d97706">{{ summary.warn || 0 }}<small>条</small></div><div class="stat-hint">缺失 1—5 小时</div></div>
      <div class="stat-card"><div class="stat-label">涉及点位<HelpTip text="窗口内出现质量问题的监测点 / 排口数量，按问题条数排序。" /></div><div class="stat-value">{{ (summary.byPoint || []).length }}<small>个</small></div><div class="stat-hint">按问题数排序</div></div>
    </div>

    <div class="grid-2" style="margin-top:18px">
      <div class="card card-pad">
        <div class="card-head"><h3 class="card-title"><span class="dot"></span> 问题点数 Top 10<HelpTip text="问题最集中的前 10 个监测点，按缺失小时累计排序，可优先排查这些点的采集链路。" /></h3><span class="soft-pill">缺失小时</span></div>
        <EChart :option="pointOption" height="280px" />
      </div>
      <div class="card card-pad">
        <div class="card-head"><h3 class="card-title"><span class="dot"></span> 问题类型<HelpTip text="按问题类型统计占比；当前以 MISSING（数据缺失）为主，恒值、突变尚未单独统计。" /></h3><span class="soft-pill">当前以缺失为主</span></div>
        <EChart :option="typeOption" height="280px" />
      </div>
    </div>

    <div class="card" style="margin-top:18px">
      <el-table :data="issues" style="width:100%" @row-click="openIssue">
        <el-table-column label="日期" width="110">
          <template #default="{ row }"><span class="mono">{{ row.monitorDate }}</span></template>
        </el-table-column>
        <el-table-column label="企业与点位" min-width="210">
          <template #default="{ row }"><b class="strong">{{ row.enterpriseName }}</b><div class="sub">{{ row.pointName }}</div></template>
        </el-table-column>
        <el-table-column label="污染物" width="110">
          <template #header>污染物<HelpTip text="监测的污染物指标；缺失、恒值、突变按污染物分别记录，避免不同污染物的异常互相掩盖。" /></template>
          <template #default="{ row }">{{ row.pollutantName }} <span class="sub">{{ row.pollutantCode }}</span></template>
        </el-table-column>
        <el-table-column label="类型" width="100">
          <template #header>类型<HelpTip text="问题类型：MISSING 表示该小时没有有效监测数据，需结合采集批次定位原因。" /></template>
          <template #default="{ row }"><el-tag size="small" type="warning" effect="plain">{{ row.issueType }}</el-tag></template>
        </el-table-column>
        <el-table-column label="级别" width="90">
          <template #header>级别<HelpTip text="ERROR 为单日缺失 ≥6 小时，WARN 为缺失 1—5 小时。" /></template>
          <template #default="{ row }"><el-tag size="small" :type="row.severity === 'ERROR' ? 'danger' : 'warning'">{{ row.severity }}</el-tag></template>
        </el-table-column>
        <el-table-column label="说明" min-width="260" prop="detail" show-overflow-tooltip>
          <template #header>说明<HelpTip text="问题明细，含缺失小时数及涉及的时段，可据此回到原始小时数据核对。" /></template>
        </el-table-column>
        <el-table-column v-if="showBatch" label="批次" width="190">
          <template #header>批次<HelpTip text="采集批次：一次按业务日期拉取模拟数据源的执行记录，用于追溯问题数据的来源。" /></template>
          <template #default="{ row }"><span class="mono tiny">{{ row.batchNo }}</span></template>
        </el-table-column>
        <el-table-column label="" width="92" align="right">
          <template #default="{ row }"><el-button link type="primary" @click.stop="openIssue(row)">详情 <el-icon><ArrowRight /></el-icon></el-button></template>
        </el-table-column>
      </el-table>
      <div v-if="!issues.length" class="empty-block"><el-icon><CircleCheck /></el-icon><span>当前窗口没有数据质量问题</span></div>
    </div>

    <el-dialog v-model="issueVisible" title="数据质量问题详情" width="620px" append-to-body destroy-on-close>
      <div v-if="activeIssue" class="issue-detail">
        <div class="issue-head">
          <div>
            <h3>{{ activeIssue.enterpriseName }}</h3>
            <p>{{ activeIssue.pointName }} · {{ activeIssue.pollutantName }}（{{ activeIssue.pollutantCode }}）</p>
          </div>
          <div class="issue-tags">
            <el-tag size="small" type="warning" effect="plain">{{ activeIssue.issueType }}</el-tag>
            <el-tag size="small" :type="activeIssue.severity === 'ERROR' ? 'danger' : 'warning'">{{ activeIssue.severity }}</el-tag>
          </div>
        </div>

        <div class="issue-grid">
          <div><span>业务日期</span><b class="mono">{{ activeIssue.monitorDate }}</b></div>
          <div><span>问题状态</span><b>{{ activeIssue.status === 'OPEN' ? '待处理' : activeIssue.status }}</b></div>
          <div><span>采集批次</span><b class="mono">{{ activeIssue.batchNo }}</b></div>
          <div><span>记录时间</span><b>{{ activeIssue.createdAt || '—' }}</b></div>
        </div>

        <div class="issue-block">
          <span>问题说明</span>
          <p>{{ activeIssue.detail || '—' }}</p>
        </div>

        <div class="issue-note">
          <el-icon><InfoFilled /></el-icon>
          <span>异常数据不静默丢弃：先按业务日期回到该点位曲线核对缺失小时，再到采集批次确认是数据源缺数、分页中断还是校验失败。</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="copyDetail">复制说明</el-button>
        <el-button @click="goBatch">查看采集批次</el-button>
        <el-button type="primary" @click="goCurve">查看该日监测曲线</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, CircleCheck, Download, InfoFilled, Refresh } from '@element-plus/icons-vue'
import api from '../api'
import EChart from '../components/EChart.vue'
import HelpTip from '../components/HelpTip.vue'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const issueVisible = ref(false)
const activeIssue = ref(null)
const showBatch = ref(window.innerWidth >= 1440)

function syncMoreColumns() {
  showBatch.value = window.innerWidth >= 1440
}
const summary = ref({})
const issues = ref([])
const range = ref(rangeFromQuery())
const filters = reactive({
  severity: String(route.query.severity || ''),
  issueType: String(route.query.issueType || '')
})

const pointOption = computed(() => {
  const data = (summary.value.byPoint || []).slice(0, 10).reverse()
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 10, right: 22, top: 10, bottom: 10, containLabel: true },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#eef4fa', type: 'dashed' } }, axisLabel: { color: '#9aa8bb', fontSize: 10 } },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (params) => {
      const row = data[params?.[0]?.dataIndex]
      if (!row) return ''
      return `${row.pointName || row.pointId}<br/>问题 ${row.count} 条`
    } },
    yAxis: { type: 'category', data: data.map((x) => x.pointName || x.pointId), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: '#5f7188', fontSize: 9, width: 96, overflow: 'truncate' } },
    series: [{ type: 'bar', data: data.map((x) => x.count), barWidth: 11, itemStyle: { color: '#f59e0b', borderRadius: [0, 8, 8, 0] }, label: { show: true, position: 'right', color: '#7d8da2', fontSize: 10 } }]
  }
})

const typeOption = computed(() => {
  const data = summary.value.byType || []
  return {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0, itemWidth: 9, itemHeight: 9, textStyle: { color: '#70829a', fontSize: 11 } },
    series: [{ type: 'pie', radius: ['50%', '70%'], center: ['50%', '43%'], itemStyle: { borderColor: '#fff', borderWidth: 4, borderRadius: 8 }, label: { show: false }, data: data.map((x, i) => ({ name: x.issueType, value: x.count, itemStyle: { color: i === 0 ? '#f59e0b' : '#3b82f6' } })) }]
  }
})

function fmtDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function defaultRange() {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - 7)
  return [fmtDate(start), fmtDate(end)]
}

function rangeFromQuery() {
  const start = String(route.query.startDate || '')
  const end = String(route.query.endDate || '')
  return start && end ? [start, end] : defaultRange()
}

function openIssue(row) {
  activeIssue.value = row
  issueVisible.value = true
}

function goCurve() {
  const issue = activeIssue.value
  if (!issue) return
  router.push({
    path: '/monitoring',
    query: {
      enterpriseId: issue.enterpriseId,
      pointId: issue.pointId,
      pollutantCode: issue.pollutantCode,
      endDate: issue.monitorDate,
      days: 7
    }
  })
}

function goBatch() {
  if (!activeIssue.value?.batchNo) return
  router.push({ path: '/collect', query: { batchNo: activeIssue.value.batchNo, bizDate: activeIssue.value.monitorDate } })
}

async function copyDetail() {
  const issue = activeIssue.value
  if (!issue) return
  const text = `${issue.monitorDate} ${issue.enterpriseName} / ${issue.pointName} / ${issue.pollutantName}：${issue.detail}`
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('问题说明已复制')
  } catch (error) {
    ElMessage.warning('浏览器未授权剪贴板，请手动选择文本复制')
  }
}

async function load() {
  loading.value = true
  try {
    const params = { startDate: range.value[0], endDate: range.value[1], severity: filters.severity, issueType: filters.issueType }
    const [summaryRes, listRes] = await Promise.all([api.get('/data-quality/summary', { params }), api.get('/data-quality', { params })])
    summary.value = summaryRes.data
    issues.value = listRes.data
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  syncMoreColumns()
  window.addEventListener('resize', syncMoreColumns)
})

onBeforeUnmount(() => window.removeEventListener('resize', syncMoreColumns))
</script>

<style scoped>
.strong { font-size: 11px; color: var(--ink); }
.sub { margin-top: 3px; font-size: 9px; color: var(--muted); }
.mono { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; }
:deep(.el-table__row) { cursor: pointer; }
.issue-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid var(--line); }
.issue-head h3 { margin: 0; color: var(--ink); font-size: 15px; }
.issue-head p { margin: 5px 0 0; color: var(--muted); font-size: 11px; }
.issue-tags { display: flex; gap: 6px; flex-shrink: 0; }
.issue-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin-top: 14px; }
.issue-grid > div { padding: 9px 11px; border: 1px solid #edf3f6; border-radius: 10px; background: #f9fcfe; }
.issue-grid span { display: block; color: var(--muted-2); font-size: 9px; }
.issue-grid b { display: block; margin-top: 4px; color: var(--ink-2); font-size: 11px; word-break: break-all; }
.issue-block { margin-top: 12px; padding: 11px 12px; border-radius: 10px; background: #fffaf2; border: 1px solid #f4e6cc; }
.issue-block span { color: #9a6a12; font-size: 9px; }
.issue-block p { margin: 5px 0 0; color: #6b5126; font-size: 11px; line-height: 1.75; }
.issue-note { display: flex; gap: 8px; align-items: flex-start; margin-top: 12px; color: var(--muted); font-size: 10px; line-height: 1.7; }
.issue-note .el-icon { margin-top: 2px; color: #24a996; flex-shrink: 0; }
</style>
