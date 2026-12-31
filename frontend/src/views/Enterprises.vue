<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">企业画像与台账</h1>
        <p class="page-sub">统一维护企业主体、生产状态、地图坐标、联络信息与排口监测点</p>
      </div>
      <div class="page-actions">
        <div class="soft-pill green">{{ list.length }} 家监管企业</div>
        <div class="soft-pill amber">{{ highRiskCount }} 家高风险</div>
        <el-button
          type="primary"
          plain
          :disabled="selectedEnterprises.length < 2 || selectedEnterprises.length > 4"
          :loading="compareLoading"
          @click="openCompare"
        >
          <el-icon><DataAnalysis /></el-icon>
          对比选中{{ selectedEnterprises.length ? ` (${selectedEnterprises.length})` : ' (2-4家)' }}
        </el-button>
        <el-button @click="exportEnterprises"><el-icon><Download /></el-icon> 导出 CSV</el-button>
        <el-button @click="openCreate"><el-icon><Plus /></el-icon> 新增企业</el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="card card-pad toolbar-card">
      <div class="toolbar-top">
        <div class="seg-tabs">
          <button
            v-for="tab in quickTabs"
            :key="tab.key"
            type="button"
            class="seg-tab"
            :class="{ active: quickFilter === tab.key }"
            @click="applyQuickFilter(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="toolbar-right">
          <el-input
            v-model="filters.keyword"
            placeholder="实时搜索企业 / 行业 / 信用代码…"
            clearable
            :prefix-icon="Search"
            style="width: 240px"
          />
          <el-select v-model="filters.region" placeholder="全部区域" clearable filterable style="width: 132px">
            <el-option v-for="r in regions" :key="r" :label="r" :value="r" />
          </el-select>
          <el-select v-model="filters.status" placeholder="台账状态" clearable style="width: 112px">
            <el-option label="在管" value="ACTIVE" />
            <el-option label="停用" value="INACTIVE" />
          </el-select>
        </div>
      </div>
    </div>

    <div class="card">
      <el-table :data="displayedList" v-loading="loading" style="width:100%" :row-class-name="rowClass" @row-click="onRowClick" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="44" />
        <el-table-column label="企业主体" min-width="250">
          <template #default="{ row }">
            <div class="company-cell">
              <div class="company-avatar" :class="`level-${(row.riskLevel || 'B').toLowerCase()}`">{{ row.name.slice(0, 1) }}</div>
              <div class="company-copy">
                <div class="company-name">
                  {{ row.name }}
                  <span v-if="row.status === 'INACTIVE'" class="row-flag">停用</span>
                  <span v-else-if="!hasCoordinate(row)" class="row-flag warn">未定位</span>
                </div>
                <div class="company-sub">{{ row.creditCode }} · {{ row.region }}</div>
                <div class="company-address">
                  <el-icon><Location /></el-icon>{{ row.address || '未维护企业地址' }}
                </div>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="行业 / 类别" min-width="120">
          <template #default="{ row }">
            <div class="industry">{{ row.industry || '未分类' }}</div>
            <el-tag size="small" :type="row.managementLevel === '重点' ? 'warning' : 'info'" effect="plain" style="margin-top:5px">
              {{ row.managementLevel }}监管
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="生产状态" width="108">
          <template #default="{ row }">
            <el-tag size="small" :type="productionMeta(row.productionStatus).type" effect="plain">
              {{ productionMeta(row.productionStatus).label }}
            </el-tag>
            <div class="state-sub">许可 {{ row.permitNo ? '已登记' : '待补录' }}</div>
          </template>
        </el-table-column>

        <el-table-column label="风险画像" width="180">
          <template #default="{ row }">
            <div class="risk-score-cell">
              <el-progress :percentage="row.riskScore || 0" :show-text="false" :stroke-width="7" :color="riskMeta(row.riskLevel).color" />
              <b :style="{ color: riskMeta(row.riskLevel).color }">{{ row.riskScore }}</b>
              <el-tag :type="riskMeta(row.riskLevel).type" size="small" effect="plain" round>{{ row.riskLevel }} 级</el-tag>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="点位 / 事件" width="104" align="center">
          <template #default="{ row }">
            <div class="mini-metrics">
              <div><b>{{ row.pointCount }}</b><span>点位</span></div>
              <div><b :class="{ hot: row.pendingEvents > 0 }">{{ row.pendingEvents }}</b><span>事件</span></div>
            </div>
          </template>
        </el-table-column>

        <el-table-column v-if="showContact" label="联络信息" min-width="180">
          <template #default="{ row }">
            <div class="contact-name">{{ row.contactName || '未维护' }}<span v-if="row.contactPhone"> · {{ row.contactPhone }}</span></div>
            <div class="contact-sub">法人 {{ row.legalRepresentative || '—' }}</div>
            <div class="contact-sub">更新 {{ row.updatedAt || '—' }}</div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="160" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openProfile(row)">画像</el-button>
            <el-button link @click.stop="openEdit(row)"><el-icon><EditPen /></el-icon> 编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <EnterpriseEditDialog v-model="editVisible" :enterprise="editing" @saved="load" />

    <el-drawer v-model="compareOpen" title="多企业横向风险对比" size="820px">
      <div v-loading="compareLoading" class="compare-wrap">
        <template v-if="compareRows.length">
          <div class="compare-charts">
            <div class="compare-panel">
              <h4>五维风险画像雷达</h4>
              <EChart :option="compareRadarOption" height="270px" />
            </div>
            <div class="compare-panel">
              <h4>近 7 日风险分走势叠加</h4>
              <EChart :option="compareTrendOption" height="270px" />
            </div>
          </div>

          <div class="compare-panel" style="margin-top: 14px">
            <h4>核心监管指标横向对比</h4>
            <el-table :data="compareRows" size="small" style="margin-top: 8px">
              <el-table-column prop="name" label="企业名称" min-width="170" />
              <el-table-column label="区域 / 行业" min-width="130">
                <template #default="{ row }">{{ row.region }} · {{ row.industry }}</template>
              </el-table-column>
              <el-table-column label="风险评分" width="100" align="center">
                <template #default="{ row }">
                  <b :style="{ color: riskMeta(row.riskLevel).color }">{{ row.riskScore }} ({{ row.riskLevel }})</b>
                </template>
              </el-table-column>
              <el-table-column prop="highEvents" label="高危事件" width="84" align="center" />
              <el-table-column prop="pendingEvents" label="待办事件" width="84" align="center" />
              <el-table-column label="数据完整度" width="96" align="center">
                <template #default="{ row }">{{ row.dataCompleteness }}%</template>
              </el-table-column>
              <el-table-column label="任务闭环率" width="96" align="center">
                <template #default="{ row }">{{ row.closureRate }}%</template>
              </el-table-column>
              <el-table-column label="" width="68" align="right">
                <template #default="{ row }">
                  <el-button link type="primary" size="small" @click="openProfile(row)">画像</el-button>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { DataAnalysis, Download, EditPen, Location, Plus, Refresh, Search } from '@element-plus/icons-vue'
import api from '../api'
import EChart from '../components/EChart.vue'
import EnterpriseEditDialog from '../components/EnterpriseEditDialog.vue'
import { downloadCsv } from '../utils/exportCsv'
import { riskMeta } from '../utils/labels'
import { productionMeta } from '../utils/dicts'
import { BEIJING_DISTRICT_NAMES } from '../utils/beijingMap'
import { can } from '../store'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const list = ref([])
const editVisible = ref(false)
const editing = ref(null)
const filters = reactive({
  keyword: String(route.query.keyword || ''),
  region: String(route.query.region || ''),
  riskLevel: String(route.query.riskLevel || ''),
  status: String(route.query.status || '')
})
const regions = BEIJING_DISTRICT_NAMES
const showContact = ref(window.innerWidth >= 1400)

function syncContactColumn() {
  showContact.value = window.innerWidth >= 1400
}

const highRiskCount = computed(() => list.value.filter((x) => ['C', 'D'].includes(x.riskLevel)).length)
const quickFilter = ref(filters.riskLevel === 'C,D' ? 'high' : 'all')

const quickTabs = [
  { key: 'all', label: '全部企业' },
  { key: 'high', label: 'C / D 高风险' },
  { key: 'key', label: '重点监管' },
  { key: 'pending', label: '有待办事件' }
]

function applyQuickFilter(key) {
  quickFilter.value = key
  if (key === 'high') {
    filters.riskLevel = 'C,D'
  } else {
    filters.riskLevel = ''
  }
  load()
}

const displayedList = computed(() => {
  if (quickFilter.value === 'key') return list.value.filter((x) => x.managementLevel === '重点')
  if (quickFilter.value === 'pending') return list.value.filter((x) => Number(x.pendingEvents || 0) > 0)
  return list.value
})

function hasCoordinate(row) {
  return Number.isFinite(Number(row.longitude)) && Number.isFinite(Number(row.latitude))
}

function rowClass({ row }) {
  return [row.status === 'INACTIVE' ? 'inactive-row' : '', !hasCoordinate(row) ? 'unlocated-row' : ''].join(' ')
}

function ensureMaintainer() {
  if (can('enterprise:edit')) return true
  ElMessage.warning('当前账号只读，请使用审核人员或管理员账号维护企业台账')
  return false
}

function openCreate() {
  if (!ensureMaintainer()) return
  editing.value = null
  editVisible.value = true
}

function openEdit(row) {
  if (!ensureMaintainer()) return
  editing.value = { ...row }
  editVisible.value = true
}

async function load() {
  loading.value = true
  try {
    const levels = String(filters.riskLevel || '').split(',').map((item) => item.trim()).filter(Boolean)
    const params = { ...filters }
    if (levels.length > 1) delete params.riskLevel
    const { data } = await api.get('/enterprises', { params })
    list.value = levels.length > 1 ? data.filter((item) => levels.includes(item.riskLevel)) : data
  } finally {
    loading.value = false
  }
}

const selectedEnterprises = ref([])
const compareOpen = ref(false)
const compareLoading = ref(false)
const compareRows = ref([])

const compareColors = ['#168779', '#3b73a6', '#c27c1c', '#bb4943']

function onSelectionChange(rows) {
  selectedEnterprises.value = rows || []
}

function onRowClick(row, column) {
  if (column?.type === 'selection') return
  openProfile(row)
}

async function openCompare() {
  if (selectedEnterprises.value.length < 2 || selectedEnterprises.value.length > 4) {
    ElMessage.warning('请勾选 2 至 4 家企业进行横向对比')
    return
  }
  compareOpen.value = true
  compareLoading.value = true
  try {
    const ids = selectedEnterprises.value.map((e) => e.id).join(',')
    const { data } = await api.get('/enterprises/compare', { params: { ids } })
    compareRows.value = Array.isArray(data) ? data : []
  } finally {
    compareLoading.value = false
  }
}

const compareRadarOption = computed(() => {
  if (!compareRows.value.length) return {}
  return {
    tooltip: {},
    legend: { bottom: 0, textStyle: { fontSize: 11, color: '#52666e' } },
    radar: {
      radius: '62%',
      center: ['50%', '44%'],
      indicator: [
        { name: '风险评分', max: 100 },
        { name: '高危压力', max: 100 },
        { name: '数据完整度', max: 100 },
        { name: '任务闭环率', max: 100 },
        { name: '待办压力', max: 100 }
      ],
      axisName: { color: '#52666e', fontSize: 11 }
    },
    series: [
      {
        type: 'radar',
        data: compareRows.value.map((r, i) => ({
          name: r.name,
          value: [
            r.riskScore || 0,
            Math.min(100, (r.highEvents || 0) * 18),
            r.dataCompleteness || 0,
            r.closureRate || 0,
            Math.min(100, (r.pendingEvents || 0) * 20)
          ],
          lineStyle: { width: 2, color: compareColors[i % compareColors.length] },
          itemStyle: { color: compareColors[i % compareColors.length] },
          areaStyle: { opacity: 0.08 }
        }))
      }
    ]
  }
})

const compareTrendOption = computed(() => {
  if (!compareRows.value.length) return {}
  const days = (compareRows.value[0]?.riskTrend || []).map((d) => d.bizDay.slice(5))
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, textStyle: { fontSize: 11, color: '#52666e' } },
    grid: { left: 36, right: 16, top: 18, bottom: 42 },
    xAxis: { type: 'category', data: days, axisLabel: { color: '#52666e', fontSize: 11 } },
    yAxis: { type: 'value', max: 100, splitLine: { lineStyle: { color: '#eef3f3', type: 'dashed' } } },
    series: compareRows.value.map((r, i) => ({
      name: r.name,
      type: 'line',
      smooth: true,
      lineStyle: { width: 2.2, color: compareColors[i % compareColors.length] },
      itemStyle: { color: compareColors[i % compareColors.length] },
      data: (r.riskTrend || []).map((d) => d.score)
    }))
  }
})

function exportEnterprises() {
  downloadCsv(
    `企业监管台账-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { label: '企业编号', key: 'id' },
      { label: '企业名称', key: 'name' },
      { label: '统一社会信用代码', key: 'creditCode' },
      { label: '所属区域', key: 'region' },
      { label: '行业', key: 'industry' },
      { label: '监管级别', key: 'managementLevel' },
      { label: '生产状态', get: (r) => productionMeta(r.productionStatus).label },
      { label: '风险评分', key: 'riskScore' },
      { label: '风险等级', key: 'riskLevel' },
      { label: '排口点位数', key: 'pointCount' },
      { label: '未闭环事件', key: 'pendingEvents' },
      { label: '联系人', key: 'contactName' },
      { label: '联系电话', key: 'contactPhone' },
      { label: '地址', key: 'address' }
    ],
    list.value
  )
}

function openProfile(row) {
  router.push(`/enterprises/${row.id}`)
}

let keywordTimer = null
watch(() => filters.keyword, () => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(load, 220)
})
watch(() => [filters.region, filters.status], load)

onMounted(() => {
  load()
  syncContactColumn()
  window.addEventListener('resize', syncContactColumn)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncContactColumn)
  if (keywordTimer) clearTimeout(keywordTimer)
})
</script>

<style scoped>
.toolbar-card { margin-bottom: 14px; padding: 12px 16px; }
.toolbar-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.toolbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.company-cell { display: flex; align-items: flex-start; gap: 10px; }
.company-avatar {
  width: 34px; height: 34px; border-radius: 8px; font-size: 14px; font-weight: 700;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  background: #f1f5f9; color: #334155;
}
.company-avatar.level-a { background: #ecfdf5; color: #047857; }
.company-avatar.level-b { background: #eff6ff; color: #1d4ed8; }
.company-avatar.level-c { background: #fffbeb; color: #b45309; }
.company-avatar.level-d { background: #fef2f2; color: #b91c1c; }

.company-copy { min-width: 0; }
.company-name { font-size: 13.5px; font-weight: 650; color: var(--ink); display: flex; align-items: center; gap: 6px; }
.company-sub { margin-top: 3px; font-size: 12px; color: var(--muted); }
.company-address {
  margin-top: 3px; max-width: 100%; display: flex; align-items: center; gap: 4px;
  font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.row-flag {
  padding: 1px 6px; border-radius: 4px; background: #f1f5f9; color: #64748b;
  font-size: 11px; font-weight: 500;
}
.row-flag.warn { background: #fffbeb; color: #b45309; }
.industry { font-size: 13px; color: var(--ink-2); }
.state-sub { margin-top: 4px; font-size: 12px; color: var(--muted); }
.risk-score-cell { display: flex; align-items: center; gap: 8px; }
.risk-score-cell .el-progress { flex: 1; }
.risk-score-cell b { width: 28px; text-align: right; font-size: 14.5px; font-variant-numeric: tabular-nums; }
.mini-metrics { display: flex; justify-content: center; gap: 16px; }
.mini-metrics div { text-align: center; }
.mini-metrics b { display: block; font-size: 15px; color: var(--ink); line-height: 1.1; font-variant-numeric: tabular-nums; }
.mini-metrics b.hot { color: #dc2626; }
.mini-metrics span { display: block; margin-top: 3px; font-size: 12px; color: var(--muted); }
.contact-name { font-size: 12.5px; color: var(--ink-2); }
.contact-sub { margin-top: 3px; font-size: 12px; color: var(--muted); }
:deep(.el-table__row) { cursor: pointer; }
:deep(.el-table__row.inactive-row) { opacity: 0.55; }
.compare-charts { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.compare-panel { border: 1px solid var(--line); border-radius: 12px; padding: 14px; background: #ffffff; }
.compare-panel h4 { margin: 0 0 8px; font-size: 14px; font-weight: 650; color: var(--ink); }
@media (max-width: 780px) { .compare-charts { grid-template-columns: 1fr; } }
</style>
