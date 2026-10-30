<template>
  <div class="page" v-loading="loading">
    <div class="page-head">
      <div>
        <h1 class="page-title">测试数据</h1>
        <p class="page-sub">异常注入真值标签与规则命中结果的逐条对照，支撑回测和论文实验</p>
      </div>
      <div class="page-actions">
        <router-link to="/backtest"><el-button type="primary" plain><el-icon><TrendCharts /></el-icon> 去回测</el-button></router-link>
        <el-button @click="exportCsv"><el-icon><Download /></el-icon> 导出 CSV</el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="card card-pad">
      <div class="filter-bar" style="margin-bottom:0">
        <el-date-picker v-model="range" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
          start-placeholder="开始日期" end-placeholder="结束日期" :clearable="false" style="width:260px" @change="load" />
        <el-select v-model="filters.ruleCode" placeholder="全部规则" clearable>
          <el-option v-for="r in ruleOptions" :key="r" :label="r" :value="r" />
        </el-select>
        <el-select v-model="filters.matchStatus" placeholder="全部命中状态" clearable>
          <el-option label="已命中" value="MATCHED" />
          <el-option label="漏报" value="MISSED" />
        </el-select>
        <el-input v-model="filters.keyword" placeholder="企业 / 点位 / 污染物" clearable :prefix-icon="Search" />
        <div class="grow"></div>
        <span class="tiny muted">{{ filteredLabels.length }} 条标签</span>
      </div>
    </div>

    <div class="metric-grid" style="margin-top:18px">
      <div class="metric-card"><span>真值标签<HelpTip text="人为注入的异常真值（模拟数据），用于验证规则效果，不代表真实企业违法事实。" /></span><b>{{ summary.labelCount || overall.labels || 0 }}</b><small>条</small></div>
      <div class="metric-card"><span>规则命中</span><b>{{ overall.detected || 0 }}</b><small>条</small></div>
      <div class="metric-card"><span>正确命中 TP</span><b class="green">{{ overall.tp || 0 }}</b></div>
      <div class="metric-card"><span>误报 FP<HelpTip text="规则命中了、但不在任何真值标签时段内的结果，计入误报。" /></span><b class="red">{{ overall.fp || 0 }}</b></div>
      <div class="metric-card"><span>漏报 FN<HelpTip text="存在真值标签、但规则未产生任何线索的时段，计入漏报。" /></span><b class="amber">{{ overall.fn || 0 }}</b></div>
      <div class="metric-card highlight"><span>Precision<HelpTip text="精确率：规则命中的线索中真正异常的比例，越高误报越少。" /></span><b>{{ pct(overall.precision) }}</b></div>
      <div class="metric-card highlight"><span>Recall<HelpTip text="召回率：真实异常中被规则成功发现的比例，越高漏报越少。" /></span><b>{{ pct(overall.recall) }}</b></div>
      <div class="metric-card highlight"><span>F1<HelpTip text="精确率与召回率的调和平均，用于综合衡量规则效果。" /></span><b>{{ pct(overall.f1) }}</b></div>
    </div>

    <div class="card card-pad" style="margin-top:18px">
      <div class="card-head"><h3 class="card-title"><span class="dot"></span> 异常剧本分布</h3><span class="soft-pill">{{ (summary.scenarios || []).length }} 类</span></div>
      <div class="scenarios">
        <div v-for="s in summary.scenarios || []" :key="s.anomalyType" class="scenario">
          <div class="scenario-icon" :class="String(s.anomalyType).toLowerCase()">{{ typeShort(s.anomalyType) }}</div>
          <div><b>{{ typeLabel(s.anomalyType) }}</b><span>{{ s.ruleCode }} · {{ s.count }} 个标签</span></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:18px">
      <el-table :data="filteredLabels" style="width:100%" @row-click="openLabel">
        <el-table-column label="日期" width="110" prop="bizDate" />
        <el-table-column label="企业与点位" min-width="230">
          <template #default="{ row }">
            <div class="strong">{{ row.enterpriseName }}</div>
            <div class="sub">{{ row.pointName }}</div>
          </template>
        </el-table-column>
        <el-table-column label="污染物" width="110">
          <template #default="{ row }"><b>{{ row.pollutantName }}</b><div class="sub">{{ row.pollutantCode }}</div></template>
        </el-table-column>
        <el-table-column label="规则 / 剧本" width="150">
          <template #default="{ row }"><b>{{ row.ruleCode }}</b> · {{ typeLabel(row.anomalyType) }}<div class="sub">{{ row.description }}</div></template>
        </el-table-column>
        <el-table-column label="预期时段" width="120">
          <template #default="{ row }">{{ row.startHour }}:00 — {{ row.endHour }}:00</template>
        </el-table-column>
        <el-table-column label="预期严重度" width="100" align="center">
          <template #default="{ row }"><el-tag :type="severityMeta(row.expectedSeverity).type" size="small" effect="plain">{{ severityMeta(row.expectedSeverity).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="命中数" width="80" align="center">
          <template #header>命中数<HelpTip text="该标签预期时段内规则实际产出的线索条数，0 表示漏报。" /></template>
          <template #default="{ row }"><span :class="['hit-count', { hit: row.detectedCount > 0 }]">{{ row.detectedCount }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="94">
          <template #header>状态<HelpTip text="已命中 = 规则在预期时段内产生了线索；漏报 = 规则未命中该异常。" /></template>
          <template #default="{ row }">
            <el-tag :type="row.detectedCount > 0 ? 'success' : 'danger'" size="small">{{ row.detectedCount > 0 ? '已命中' : '漏报' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="" width="86" align="right">
          <template #default="{ row }"><el-button link type="primary" @click.stop="openLabel(row)">详情</el-button></template>
        </el-table-column>
      </el-table>
      <div v-if="!filteredLabels.length" class="empty-block"><el-icon><DataAnalysis /></el-icon><span>当前筛选条件下没有测试标签</span></div>
    </div>

    <el-dialog v-model="labelVisible" title="测试标签详情" width="600px" append-to-body destroy-on-close>
      <div v-if="activeLabel" class="label-detail">
        <div class="label-head">
          <div>
            <h3>{{ activeLabel.enterpriseName }}</h3>
            <p>{{ activeLabel.pointName }} · {{ activeLabel.pollutantName }}（{{ activeLabel.pollutantCode }}）</p>
          </div>
          <el-tag :type="activeLabel.detectedCount > 0 ? 'success' : 'danger'" effect="plain">{{ activeLabel.detectedCount > 0 ? '已命中' : '漏报' }}</el-tag>
        </div>
        <div class="label-grid">
          <div><span>业务日期</span><b class="mono">{{ activeLabel.bizDate }}</b></div>
          <div><span>规则</span><b>{{ activeLabel.ruleCode }}</b></div>
          <div><span>异常剧本</span><b>{{ typeLabel(activeLabel.anomalyType) }}</b></div>
          <div><span>预期严重度</span><b>{{ severityMeta(activeLabel.expectedSeverity).label }}</b></div>
          <div><span>预期时段</span><b>{{ activeLabel.startHour }}:00 — {{ activeLabel.endHour }}:00</b></div>
          <div><span>命中线索</span><b>{{ activeLabel.detectedCount }} 条</b></div>
        </div>
        <div class="label-desc">
          <span>剧本说明</span>
          <p>{{ activeLabel.description || '—' }}</p>
        </div>
        <div class="label-note">测试标签由模拟源异常剧本生成，仅用于评估规则命中效果，不代表真实企业违法事实。</div>
      </div>
      <template #footer>
        <el-button @click="labelVisible = false">关闭</el-button>
        <el-button type="primary" @click="goRule">查看该规则最近线索</el-button>
      </template>
    </el-dialog>

    <div class="card card-pad tip-card" style="margin-top:18px">
      <div class="card-head"><h3 class="card-title"><span class="dot"></span> 数据口径</h3></div>
      <div class="tip-grid">
        <div><b>标签来源</b><span>模拟源内置 6 类异常剧本，按点位、污染物、规则、小时段生成真值标签。</span></div>
        <div><b>命中判断</b><span>同一规则 + 点位 + 污染物 + 日期的规则结果计为命中；标签数为真值，检测数超出部分计入 FP。</span></div>
        <div><b>使用方式</b><span>在回测页运行指定日期窗口，指标会落到回测批次，便于版本对比。</span></div>
        <div><b>注意</b><span>结果依赖合成数据，不代表真实业务准确率；时间边界和状态排除仍需细粒度评估。</span></div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { DataAnalysis, Download, Refresh, Search, TrendCharts } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import { severityMeta } from '../utils/labels'

const router = useRouter()
const labelVisible = ref(false)
const activeLabel = ref(null)
const loading = ref(false)
const summary = ref({})
const labels = ref([])
const range = ref(defaultRange())
const filters = reactive({ ruleCode: '', matchStatus: '', keyword: '' })

const overall = computed(() => summary.value.overall || {})
const ruleOptions = computed(() => [...new Set(labels.value.map((x) => x.ruleCode).filter(Boolean))].sort())
const filteredLabels = computed(() => labels.value.filter((x) => {
  if (filters.ruleCode && x.ruleCode !== filters.ruleCode) return false
  if (filters.matchStatus === 'MATCHED' && !(x.detectedCount > 0)) return false
  if (filters.matchStatus === 'MISSED' && x.detectedCount > 0) return false
  if (filters.keyword) {
    const text = `${x.enterpriseName} ${x.pointName} ${x.pollutantName} ${x.ruleCode}`.toLowerCase()
    if (!text.includes(filters.keyword.toLowerCase())) return false
  }
  return true
}))

function fmtDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function defaultRange() {
  const end = new Date()
  const start = new Date()
  start.setDate(start.getDate() - 7)
  return [fmtDate(start), fmtDate(end)]
}
function pct(value) { return `${(Number(value || 0) * 100).toFixed(1)}%` }
function typeLabel(type) {
  return { EXCEED: '浓度超限', MISSING: '数据缺失', CONSTANT: '连续恒值', JUMP: '异常突变', STATUS: '状态不一致' }[type] || type
}
function typeShort(type) {
  return { EXCEED: '超', MISSING: '缺', CONSTANT: '恒', JUMP: '突', STATUS: '态' }[type] || '异'
}

function openLabel(row) {
  activeLabel.value = row
  labelVisible.value = true
}

function goRule() {
  if (!activeLabel.value?.ruleCode) return
  labelVisible.value = false
  router.push({ path: '/rules', query: { rule: activeLabel.value.ruleCode } })
}

async function load() {
  loading.value = true
  try {
    const params = { startDate: range.value[0], endDate: range.value[1] }
    const [summaryRes, labelsRes] = await Promise.all([api.get('/test-data/summary', { params }), api.get('/test-data/labels', { params })])
    summary.value = summaryRes.data
    labels.value = labelsRes.data
  } finally {
    loading.value = false
  }
}

function exportCsv() {
  const headers = ['日期', '企业', '点位', '污染物', '规则', '异常类型', '预期时段', '预期严重度', '命中数', '状态']
  const rows = filteredLabels.value.map((x) => [
    x.bizDate, x.enterpriseName, x.pointName, x.pollutantName, x.ruleCode,
    typeLabel(x.anomalyType), `${x.startHour}:00-${x.endHour}:00`,
    x.expectedSeverity, x.detectedCount, x.detectedCount > 0 ? '已命中' : '漏报'
  ])
  const csv = '\ufeff' + [headers, ...rows].map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `test-labels-${range.value[0]}-${range.value[1]}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(load)
</script>

<style scoped>
.metric-card b.green, .green { color: var(--success); }
.metric-card b.red, .red { color: var(--red); }
.metric-card b.amber, .amber { color: var(--amber); }
.scenarios { display: flex; gap: 10px; flex-wrap: wrap; }
.scenario { display: flex; align-items: center; gap: 9px; border: 1px solid var(--line); background: #f9fcfe; border-radius: 11px; padding: 9px 12px; min-width: 160px; }
.scenario-icon { width: 30px; height: 30px; border-radius: 8px; background: #eaf1f7; color: var(--blue); display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; }
.scenario-icon.exceed { background: #f9e9e7; color: var(--red); }
.scenario-icon.missing { background: #faf1df; color: var(--amber); }
.scenario-icon.constant { background: #f3f0ff; color: #7c3aed; }
.scenario-icon.jump { background: #eaf1f7; color: var(--blue); }
.scenario-icon.status { background: #e8f3f1; color: var(--success); }
.scenario b { display: block; font-size: 11px; color: var(--ink); }
.scenario span { display: block; margin-top: 3px; font-size: 9px; color: var(--muted); }
.strong { font-size: 11px; font-weight: 700; color: var(--ink); }
.sub { margin-top: 3px; font-size: 9px; color: var(--muted); line-height: 1.5; }
.hit-count { display: inline-flex; min-width: 24px; height: 22px; border-radius: 6px; align-items: center; justify-content: center; background: #f9e9e7; color: var(--red); font-size: 11px; font-weight: 650; }
.hit-count.hit { background: #e8f3f1; color: var(--success); }
.tip-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 11px; }
.tip-grid div { padding: 12px; background: #f9fcfe; border: 1px solid #eef5fa; border-radius: 11px; }
.tip-grid b { display: block; font-size: 11px; color: var(--ink); margin-bottom: 5px; }
.tip-grid span { font-size: 10px; line-height: 1.7; color: var(--muted); }
@media (max-width: 1280px) { .tip-grid { grid-template-columns: 1fr 1fr; } }
@media (max-width: 700px) { .tip-grid { grid-template-columns: 1fr; } }
:deep(.el-table__row) { cursor: pointer; }
.label-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.label-head h3 { margin: 0; color: var(--ink); font-size: 15px; }
.label-head p { margin: 5px 0 0; color: var(--muted); font-size: 11px; }
.label-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.label-grid > div { padding: 9px 11px; border: 1px solid #edf3f6; border-radius: 10px; background: #f9fcfe; }
.label-grid span { display: block; color: var(--muted-2); font-size: 8px; }
.label-grid b { display: block; margin-top: 4px; color: var(--ink-2); font-size: 11px; }
.label-desc { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #fffaf2; border: 1px solid #f4e6cc; }
.label-desc span { color: #9a6a12; font-size: 9px; }
.label-desc p { margin: 5px 0 0; color: #6b5126; font-size: 11px; line-height: 1.7; }
.label-note { margin-top: 12px; color: var(--muted); font-size: 9px; line-height: 1.65; }
</style>
