<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">采集批次</h1>
        <p class="page-sub">每日调用模拟数据源接口，记录水位、应收实收和失败明细</p>
      </div>
      <div class="page-actions">
        <router-link to="/data-quality"><el-button><el-icon><CircleCheck /></el-icon> 数据质量</el-button></router-link>
        <el-button type="primary" :loading="collecting" @click="runCollect"><el-icon><VideoPlay /></el-icon> 运行今日采集</el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="stat-grid">
      <div v-for="card in cards" :key="card.label" class="stat-card">
        <div class="stat-label">{{ card.label }}<HelpTip v-if="card.tip" :text="card.tip" /></div>
        <div class="stat-value" :style="{ color: card.color }">{{ card.value }}</div>
        <div class="stat-hint">{{ card.hint }}</div>
      </div>
    </div>

    <div class="card" style="margin-top:18px">
      <el-table :data="batches" v-loading="loading" style="width:100%" :row-class-name="batchRowClass" @row-click="openBatch">
        <el-table-column label="批次" min-width="200">
          <template #header>批次<HelpTip text="一次按业务日期拉取模拟数据源的执行记录，批次号可追溯每条小时数据的来源；点击任意一行查看批次详情。" /></template>
          <template #default="{ row }">
            <div class="batch-no">{{ row.batchNo }}</div>
            <div class="batch-source">{{ row.source }} · {{ row.bizDate }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="105">
          <template #default="{ row }">
            <el-tag :type="row.status === 'SUCCESS' ? 'success' : row.status === 'RUNNING' ? 'warning' : 'danger'" size="small">
              {{ row.status === 'SUCCESS' ? '成功' : row.status === 'RUNNING' ? '运行中' : row.status === 'PARTIAL' ? '部分成功' : row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="应收 / 实收" width="135">
          <template #header>应收 / 实收<HelpTip text="应收是应到条数（点位 × 污染物 × 24 小时），实收是实际入库条数；两者不等说明采集不完整。" /></template>
          <template #default="{ row }"><span class="mono">{{ row.expectedCount }} / {{ row.receivedCount }}</span></template>
        </el-table-column>
        <el-table-column label="成功 / 失败" width="125">
          <template #header>成功 / 失败<HelpTip text="成功为校验通过并写入小时数据的条数，失败为解析或校验未通过、需补采的条数。" /></template>
          <template #default="{ row }"><span class="mono success">{{ row.successCount }}</span> / <span class="mono fail">{{ row.failedCount }}</span></template>
        </el-table-column>
        <el-table-column label="开始时间" width="160" prop="startedAt" />
        <el-table-column v-if="showEndedAt" label="结束时间" width="160" prop="finishedAt" />
        <el-table-column label="说明" min-width="220" prop="message" show-overflow-tooltip />
        <el-table-column label="" width="88" align="right">
          <template #default="{ row }"><el-button link type="primary" @click.stop="openBatch(row)">详情 <el-icon><ArrowRight /></el-icon></el-button></template>
        </el-table-column>
      </el-table>
      <div v-if="!loading && !batches.length" class="empty-block"><el-icon><Download /></el-icon><span>暂无采集批次，点击右上角运行今日采集</span></div>
    </div>

    <el-drawer v-model="batchVisible" size="560px" :with-header="false" destroy-on-close>
      <div v-if="activeBatch" class="drawer-body">
        <div class="drawer-head">
          <div>
            <div class="drawer-kicker">COLLECT BATCH</div>
            <h2 class="drawer-title">{{ activeBatch.batchNo }}</h2>
            <p class="drawer-sub">{{ activeBatch.source }} · 业务日期 {{ activeBatch.bizDate }}</p>
          </div>
          <el-tag :type="batchStatusMeta(activeBatch.status).type" effect="plain">{{ batchStatusMeta(activeBatch.status).label }}</el-tag>
        </div>

        <div class="detail-stat-grid">
          <div><span>应收数据</span><b>{{ activeBatch.expectedCount || 0 }}</b><em>点位 × 污染物 × 24h</em></div>
          <div><span>实收数据</span><b>{{ activeBatch.receivedCount || 0 }}</b><em>实际入库条数</em></div>
          <div><span>成功</span><b class="green">{{ activeBatch.successCount || 0 }}</b><em>校验通过</em></div>
          <div><span>失败</span><b :class="activeBatch.failedCount ? 'red' : 'green'">{{ activeBatch.failedCount || 0 }}</b><em>需补采重跑</em></div>
        </div>

        <div class="detail-section">
          <h3>执行信息</h3>
          <dl class="detail-list">
            <div><dt>业务日期</dt><dd>{{ activeBatch.bizDate || '—' }}</dd></div>
            <div><dt>数据来源</dt><dd>{{ activeBatch.source || '—' }}</dd></div>
            <div><dt>开始时间</dt><dd>{{ activeBatch.startedAt || '—' }}</dd></div>
            <div><dt>结束时间</dt><dd>{{ activeBatch.finishedAt || '—' }}</dd></div>
            <div><dt>数据完整率</dt><dd>{{ completenessText }}</dd></div>
            <div v-if="activeBatch.originalBatchNo"><dt>补采来源</dt><dd class="mono">{{ activeBatch.originalBatchNo }}</dd></div>
            <div class="full"><dt>执行说明</dt><dd>{{ activeBatch.message || '—' }}</dd></div>
          </dl>
        </div>

        <div class="detail-note">
          <el-icon><InfoFilled /></el-icon>
          <span>批次按业务日期幂等：重跑只补采缺失或失败的数据，不会重复写入。失败条数不为 0 时，先核对数据源与校验日志，再决定是否重跑。</span>
        </div>

        <div class="drawer-actions">
          <el-button @click="goQuality"><el-icon><CircleCheck /></el-icon> 查看该日质量问题</el-button>
          <el-button v-if="isAdmin" type="primary" :loading="rerunning" @click="rerunBatch">
            <el-icon><RefreshRight /></el-icon> 重跑该日采集
          </el-button>
        </div>
      </div>
    </el-drawer>

    <div class="card card-pad" style="margin-top:18px">
      <div class="card-head">
        <h3 class="card-title"><span class="dot"></span> 数据源配置</h3>
        <el-button v-if="isAdmin" link type="primary" @click="openSource"><el-icon><Edit /></el-icon> 编辑</el-button>
      </div>
      <div v-for="source in dataSources" :key="source.id" class="source-row">
        <div class="source-icon">{{ source.sourceType }}</div>
        <div class="source-main">
          <b>{{ source.name }}</b>
          <span>{{ source.baseUrl }}</span>
          <small>鉴权 {{ source.authType }} · 版本 {{ source.version }} · {{ source.description }}</small>
        </div>
        <el-tag :type="source.enabled ? 'success' : 'info'" size="small">{{ source.enabled ? '启用' : '停用' }}</el-tag>
      </div>
      <div v-if="!dataSources.length" class="muted tiny">尚未配置数据源</div>
    </div>

    <el-dialog v-model="sourceVisible" title="编辑数据源" width="520px" append-to-body destroy-on-close>
      <el-form v-if="editingSource" label-position="top">
        <el-form-item label="数据源名称"><el-input v-model="editingSource.name" disabled /></el-form-item>
        <el-form-item label="接口地址"><el-input v-model="editingSource.baseUrl" /></el-form-item>
        <el-form-item label="鉴权方式"><el-input v-model="editingSource.authType" /></el-form-item>
        <el-form-item label="版本"><el-input v-model="editingSource.version" style="width:180px" /></el-form-item>
        <el-form-item label="说明"><el-input v-model="editingSource.description" type="textarea" :rows="3" /></el-form-item>
        <el-form-item label="启用"><el-switch v-model="editingSource.enabled" active-color="#168779" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="sourceVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingSource" @click="saveSource">保存</el-button>
      </template>
    </el-dialog>

    <div class="card card-pad" style="margin-top:18px">
      <div class="card-head">
        <h3 class="card-title"><span class="dot"></span> 模拟数据源契约</h3>
        <span class="soft-pill green">MOCK-SOURCE · v1</span>
      </div>
      <div class="contract">
        <div class="contract-item"><span>基础资料</span><code>GET /mock-source/v1/base-data</code><small>企业、排口、点位、污染物</small></div>
        <div class="contract-item"><span>小时数据</span><code>GET /mock-source/v1/monitoring?bizDate=YYYY-MM-DD</code><small>按日期分页返回，含 6 类异常剧本</small></div>
        <div class="contract-item"><span>采集策略<HelpTip text="批次幂等：同一业务日期重复采集不会产生重复数据，只补采缺失或失败的记录，可安全重跑。" /></span><code>每日 02:00 拉取 T-1</code><small>批次幂等、重跑、补采和失败重试</small></div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, CircleCheck, Edit, InfoFilled, Refresh, RefreshRight, VideoPlay } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import { can } from '../store'

const route = useRoute()
const loading = ref(false)
const showEndedAt = ref(window.innerWidth >= 1440)

function syncMoreColumns() {
  showEndedAt.value = window.innerWidth >= 1440
}
const collecting = ref(false)
const savingSource = ref(false)
const batches = ref([])
const dataSources = ref([])
const sourceVisible = ref(false)
const editingSource = ref(null)
const isAdmin = can('collect:run')
const batchVisible = ref(false)
const activeBatch = ref(null)
const rerunning = ref(false)
const focusBatchNo = ref(String(route.query.batchNo || ''))
let focusApplied = false

const completenessText = computed(() => {
  const expected = Number(activeBatch.value?.expectedCount || 0)
  const received = Number(activeBatch.value?.receivedCount || 0)
  if (!expected) return '—'
  return `${((received * 100) / expected).toFixed(1)}%（${received} / ${expected}）`
})

function batchStatusMeta(status) {
  return {
    SUCCESS: { label: '成功', type: 'success' },
    RUNNING: { label: '运行中', type: 'warning' },
    PARTIAL: { label: '部分成功', type: 'warning' },
    FAILED: { label: '失败', type: 'danger' }
  }[status] || { label: status || '未知', type: 'info' }
}

function batchRowClass({ row }) {
  return focusBatchNo.value && row.batchNo === focusBatchNo.value ? 'focus-row' : ''
}

const latest = computed(() => batches.value[0] || {})
const cards = computed(() => [
  { label: '最近批次', value: latest.value.batchNo ? '…' + latest.value.batchNo.slice(-8) : '—', hint: latest.value.bizDate || '暂无采集', color: '#13253d' },
  { label: '应收数据', value: latest.value.expectedCount || 0, hint: '按日点位 × 污染物 × 24h', tip: '应收是本次采集应到的数据量，按点位、污染物和 24 小时估算。', color: '#3b82f6' },
  { label: '实收数据', value: latest.value.receivedCount || 0, hint: `成功 ${latest.value.successCount || 0} 条`, tip: '实收是接口实际返回并入库的条数，低于应收说明数据源缺数或分页中断。', color: '#168779' },
  { label: '失败数据', value: latest.value.failedCount || 0, hint: '失败明细会保留并支持补采', tip: '校验或解析未通过的条数，失败明细会保留，可按批次补采重跑。', color: '#ef4444' }
])

async function load() {
  loading.value = true
  try {
    const { data } = await api.get('/collect-batches', { params: { limit: focusBatchNo.value ? 100 : 40 } })
    batches.value = data
    if (focusBatchNo.value && !focusApplied) {
      focusApplied = true
      const found = batches.value.find((item) => item.batchNo === focusBatchNo.value)
      if (found) {
        openBatch(found)
      } else {
        const bizDate = String(route.query.bizDate || '')
        const sameDay = bizDate ? batches.value.find((item) => item.bizDate === bizDate) : null
        if (sameDay) {
          focusBatchNo.value = sameDay.batchNo
          ElMessage.info('该质量问题来自初始化质量检查，已定位到同一业务日的采集批次')
          openBatch(sameDay)
        } else {
          ElMessage.info('最近批次中没有该批次号，请按业务日期核对')
        }
      }
    }
  } finally {
    loading.value = false
  }
}

async function openBatch(row) {
  activeBatch.value = row
  batchVisible.value = true
  try {
    const { data } = await api.get(`/collect-batches/${row.id}`)
    if (data) activeBatch.value = data
  } catch (error) {
    // 列表数据已足够展示，详情接口失败时保留当前内容
  }
}

const router = useRouter()

function goQuality() {
  if (!activeBatch.value?.bizDate) return
  router.push({ path: '/data-quality', query: { startDate: activeBatch.value.bizDate, endDate: activeBatch.value.bizDate } })
}

async function rerunBatch() {
  if (!activeBatch.value?.bizDate) return
  await ElMessageBox.confirm(
    `将按业务日期 ${activeBatch.value.bizDate} 重新采集，已入库且校验通过的记录不会重复写入。是否继续？`,
    '重跑采集批次',
    { type: 'warning', confirmButtonText: '开始重跑' }
  )
  rerunning.value = true
  try {
    const { data } = await api.post('/collect-batches', { bizDate: activeBatch.value.bizDate })
    ElMessage.success(`重跑完成：${data.batchNo}，接收 ${data.receivedCount} 条`)
    batchVisible.value = false
    await load()
  } finally {
    rerunning.value = false
  }
}

async function loadSources() {
  const { data } = await api.get('/data-sources')
  dataSources.value = data
}

function openSource() {
  const source = dataSources.value[0]
  if (!source) return
  editingSource.value = { ...source }
  sourceVisible.value = true
}

async function saveSource() {
  if (!editingSource.value) return
  savingSource.value = true
  try {
    await api.put(`/data-sources/${editingSource.value.id}`, {
      name: editingSource.value.name,
      baseUrl: editingSource.value.baseUrl,
      authType: editingSource.value.authType,
      version: editingSource.value.version,
      description: editingSource.value.description,
      enabled: editingSource.value.enabled
    })
    ElMessage.success('数据源配置已保存')
    sourceVisible.value = false
    await loadSources()
  } finally {
    savingSource.value = false
  }
}

async function runCollect() {
  collecting.value = true
  try {
    const d = new Date()
    const bizDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const { data } = await api.post('/collect-batches', { bizDate })
    ElMessage.success(`批次 ${data.batchNo} 完成：接收 ${data.receivedCount} 条，新增线索 ${data.clues ?? 0} 条`)
    await load()
  } finally {
    collecting.value = false
  }
}

onMounted(() => {
  load()
  loadSources()
  syncMoreColumns()
  window.addEventListener('resize', syncMoreColumns)
})

onBeforeUnmount(() => window.removeEventListener('resize', syncMoreColumns))
</script>

<style scoped>
.batch-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.batch-card { padding: 18px 20px; }
.batch-label { font-size: 11px; color: var(--muted); }
.batch-value { margin-top: 9px; font-size: 30px; font-weight: 800; line-height: 1; letter-spacing: -0.8px; }
.batch-hint { margin-top: 8px; font-size: 10px; color: var(--muted-2); }
.batch-no { font-size: 12px; font-weight: 700; color: var(--ink); font-family: "Cascadia Code", Consolas, monospace; }
.batch-source { margin-top: 4px; font-size: 10px; color: var(--muted); }
.mono { font-family: "Cascadia Code", Consolas, monospace; font-size: 11px; }
.success { color: #16a34a; }
.fail { color: #dc2626; }
.source-row { display: flex; align-items: center; gap: 11px; padding: 11px 12px; border-radius: 11px; background: #f9fcfe; border: 1px solid #eef5fa; margin-bottom: 8px; }
.source-icon { width: 40px; height: 30px; border-radius: 8px; background: #e8f3f1; color: #0d6e64; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 700; flex-shrink: 0; }
.source-main { flex: 1; min-width: 0; }
.source-main b { display: block; font-size: 11px; color: var(--ink); }
.source-main span { display: block; margin-top: 3px; font-size: 10px; color: var(--teal-dark); font-family: "Cascadia Code", Consolas, monospace; }
.source-main small { display: block; margin-top: 3px; font-size: 9px; color: var(--muted); }
.contract { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.contract-item { border: 1px solid var(--line); background: #f9fcfe; border-radius: 12px; padding: 13px; display: flex; flex-direction: column; gap: 6px; }
.contract-item span { font-size: 10px; color: var(--muted); }
.contract-item code { font-size: 11px; color: #1c5364; background: #eef8f6; border-radius: 6px; padding: 6px 8px; word-break: break-all; }
.contract-item small { font-size: 10px; color: var(--muted-2); }
@media (max-width: 1100px) {
  .batch-grid { grid-template-columns: 1fr 1fr; }
  .contract { grid-template-columns: 1fr; }
}

.drawer-body { padding: 4px 4px 24px; }
.drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding-bottom: 16px; border-bottom: 1px solid var(--line); }
.drawer-kicker { color: #96a9b5; font-family: "Cascadia Code", Consolas, monospace; font-size: 8px; letter-spacing: 1.4px; }
.drawer-title { margin: 6px 0 0; font-size: 19px; color: var(--ink); word-break: break-all; }
.drawer-sub { margin: 5px 0 0; color: var(--muted); font-size: 11px; }
.detail-stat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; margin-top: 16px; }
.detail-stat-grid > div { padding: 11px 12px; border: 1px solid #edf3f6; border-radius: 11px; background: #f9fcfe; }
.detail-stat-grid span { display: block; color: var(--muted); font-size: 9px; }
.detail-stat-grid b { display: block; margin-top: 5px; color: var(--ink); font-size: 19px; line-height: 1; }
.detail-stat-grid em { display: block; margin-top: 4px; color: var(--muted-2); font-size: 8px; font-style: normal; }
.green { color: #16a34a !important; }
.red { color: #dc2626 !important; }
.detail-section { margin-top: 18px; }
.detail-section h3 { margin: 0 0 10px; color: var(--ink); font-size: 12px; }
.detail-list { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; margin: 0; }
.detail-list > div { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 9px; background: #fafcfd; }
.detail-list > div.full { grid-column: 1 / -1; }
.detail-list dt { color: var(--muted-2); font-size: 9px; }
.detail-list dd { margin: 0; color: var(--ink-2); font-size: 11px; line-height: 1.6; word-break: break-all; }
.detail-note { display: flex; gap: 8px; align-items: flex-start; margin-top: 16px; padding: 10px 12px; border-radius: 10px; background: #f3fbf9; color: #4c7b74; font-size: 10px; line-height: 1.7; }
.detail-note .el-icon { margin-top: 2px; flex-shrink: 0; }
.drawer-actions { display: flex; justify-content: flex-end; gap: 9px; margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--line); }
:deep(.el-table__row) { cursor: pointer; }
:deep(.focus-row) { background: #f2fbf9; }
</style>
