<template>
  <div class="page">
    <div class="page-head events-head">
      <div>
        <h1 class="page-title">事件工作台</h1>
        <p class="page-sub">自动规则与人工线索汇入同一证据池，聚合为异常事件；先看证据和 AI 依据，再由人确认并下发核查</p>
      </div>
      <div class="page-actions">
        <div class="soft-pill green">{{ events.length }} 个事件</div>
        <el-button v-if="can('event:assess')" type="primary" @click="openManual"><el-icon><CirclePlus /></el-icon> 手工新增线索</el-button>
        <el-button
          v-if="can('event:assess') && selectedEvents.length"
          type="warning"
          plain
          :loading="batchRunning"
          @click="runBatchAction('ai-assess')"
        >
          <el-icon><MagicStick /></el-icon> 批量 AI 研判 ({{ selectedEvents.length }})
        </el-button>
        <el-button
          v-if="can('event:review') && selectedEvents.length"
          type="success"
          plain
          :loading="batchRunning"
          @click="runBatchAction('confirm')"
        >
          <el-icon><CircleCheck /></el-icon> 批量确认 ({{ selectedEvents.length }})
        </el-button>
        <el-button :disabled="selectedEvents.length < 2" @click="mergeSelected">
          合并选中{{ selectedEvents.length ? ` (${selectedEvents.length})` : '' }}
        </el-button>
        <el-button @click="exportEvents"><el-icon><Download /></el-icon> 导出 CSV</el-button>
        <router-link to="/reports"><el-button><el-icon><Document /></el-icon> 报告库</el-button></router-link>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="page-kpis">
      <div v-for="stat in eventStats" :key="stat.label" class="page-kpi" :class="`tone-${stat.tone}`">
        <span class="page-kpi-icon"><el-icon><component :is="stat.icon" /></el-icon></span>
        <div class="page-kpi-copy">
          <span>{{ stat.label }}</span>
          <b>{{ stat.value }}<small>{{ stat.unit }}</small></b>
          <em>{{ stat.hint }}</em>
        </div>
      </div>
    </div>

    <div class="card card-pad toolbar-card">
      <div class="toolbar-top">
        <div class="seg-tabs">
          <button
            v-for="tab in quickStatusTabs"
            :key="tab.value"
            type="button"
            class="seg-tab"
            :class="{ active: filters.status === tab.value }"
            @click="filters.status = tab.value"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="toolbar-right">
          <button
            type="button"
            class="p1-toggle"
            :class="{ active: filters.priority === 'P1' }"
            @click="filters.priority = filters.priority === 'P1' ? '' : 'P1'"
          >
            仅看 P1 紧急 ({{ p1Count }})
          </button>
          <el-input
            v-model="filters.keyword"
            placeholder="实时搜索事件、企业、排口…"
            clearable
            :prefix-icon="Search"
            style="width: 240px"
          />
          <el-select v-model="filters.priority" placeholder="优先级" clearable style="width: 112px">
            <el-option label="P1 紧急" value="P1" />
            <el-option label="P2 关注" value="P2" />
            <el-option label="P3 常规" value="P3" />
          </el-select>
          <el-button v-if="filters.enterpriseId" plain @click="clearEnterpriseFilter">
            清除企业筛选
          </el-button>
        </div>
      </div>
    </div>

    <div class="card">
      <el-table :data="events" v-loading="loading" style="width:100%" @row-click="onRowClick" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="44" />
        <el-table-column label="事件号" width="136">
          <template #default="{ row }"><span class="event-no">{{ row.eventNo }}</span></template>
        </el-table-column>
        <el-table-column label="事件" min-width="260">
          <template #header>
            事件
            <HelpTip text="点击任意一行即可在右侧滑出快审抽屉，原地完成研判、确认与派单，无需离开列表。" />
          </template>
          <template #default="{ row }">
            <div class="event-cell">
              <div class="priority-mark" :class="row.priority?.toLowerCase()">{{ row.priority }}</div>
              <div class="event-main">
                <div class="event-title">{{ row.title }}</div>
                <div class="event-sub">{{ row.enterpriseName }} · {{ row.pointName }} · {{ row.pollutantName }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="96">
          <template #default="{ row }"><el-tag :type="statusMeta(row.status).type" size="small">{{ statusMeta(row.status).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="严重度" width="84">
          <template #default="{ row }"><el-tag :type="severityMeta(row.maxSeverity).type" size="small" effect="plain">{{ severityMeta(row.maxSeverity).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="可信度" width="140">
          <template #default="{ row }">
            <div class="cred-bar">
              <el-progress :percentage="row.credibility || 0" :show-text="false" :stroke-width="6" :color="credColor(row.credibility)" />
              <span>{{ row.credibility || 0 }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="线索" width="76" align="center">
          <template #default="{ row }"><span class="clue-count-text">{{ row.clueCount }} 条</span></template>
        </el-table-column>
        <el-table-column prop="startTime" label="发生时间" width="136" />
        <el-table-column label="操作" width="128" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openDrawer(row)">快审</el-button>
            <el-button link @click.stop="openEvent(row)">一案一档</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!loading && !events.length" class="empty-block"><el-icon><Warning /></el-icon><span>没有符合条件的异常事件</span></div>
    </div>

    <el-drawer v-model="drawer" size="760px" :with-header="false" class="event-drawer">
      <div v-if="detail" class="drawer-body">
        <div class="drawer-head">
          <div class="drawer-title-row">
            <el-tag :type="priorityMeta(detail.event.priority).type" effect="dark">{{ priorityMeta(detail.event.priority).label }}</el-tag>
            <el-tag :type="statusMeta(detail.event.status).type">{{ statusMeta(detail.event.status).label }}</el-tag>
            <span class="drawer-no">{{ detail.event.eventNo }}</span>
            <div class="drawer-head-btns">
              <el-button size="small" plain @click="openEvent(detail.event)">
                全屏一案一档 <el-icon class="el-icon--right"><ArrowRight /></el-icon>
              </el-button>
              <el-button size="small" type="primary" plain @click="generateReport">
                <el-icon><Document /></el-icon> 生成报告
              </el-button>
            </div>
          </div>
          <h2>{{ detail.event.title }}</h2>
          <p>{{ detail.event.enterpriseName }} · {{ detail.event.pointName }} · {{ detail.event.pollutantName }}</p>
          <div class="drawer-meta">
            <span><b>时间</b>{{ detail.event.startTime }} 至 {{ detail.event.endTime }}</span>
            <span><b>可信度<HelpTip text="事件级可信度，0–100 分，越高越值得优先核实；单条线索的可信度见下方「触发证据」。" /></b>{{ detail.event.credibility }}</span>
            <span><b>关联线索</b>{{ detail.event.clueCount }} 条</span>
            <span><b>标准</b>{{ detail.event.standardRef }}</span>
          </div>
        </div>

        <div class="section">
          <div class="section-head">
            <h3>证据链与 AI 辅助研判 <HelpTip text="证据链是规则命中的原始小时值、时间范围和辅助字段，可追溯到采集批次；下方按线索逐条列出。" /></h3>
            <div class="section-actions">
              <span class="muted tiny">AI 结论仅作辅助，不替代人工判断</span>
              <el-button v-if="canSplit" size="small" :disabled="!splitSelected.length" @click="splitSelectedClues">
                拆分选中{{ splitSelected.length ? ` (${splitSelected.length})` : '' }}
                <span @click.stop><HelpTip text="把误聚合的线索拆到新事件，避免研判口径混乱；拆分后可在列表中选中两个事件再合并。" /></span>
              </el-button>
            </div>
          </div>

          <div v-for="clue in detail.clues" :key="clue.id" class="clue-card">
            <div class="clue-head">
              <div class="clue-title">
                <el-tag :type="severityMeta(clue.severity).type" size="small">{{ clue.ruleCode }} {{ clue.ruleName }}</el-tag>
                <el-tag :type="statusMeta(clue.status).type" size="small" effect="plain">{{ statusMeta(clue.status).label }}</el-tag>
                <el-tag
                  v-if="clue.ai?.content?.jev?.risk"
                  size="small"
                  effect="plain"
                  :type="clue.ai.content.jev.routing === 'auto' ? 'success' : 'warning'"
                >
                  JEV {{ jevPct(clue.ai.content.jev.risk.probability) }}% ·
                  {{ clue.ai.content.jev.routing === 'auto' ? '可自动流转' : '建议复核' }}
                </el-tag>
                <span v-if="clue.source === 'MANUAL'" class="manual-badge"><el-icon><EditPen /></el-icon> 人工标记</span>
                <span class="clue-time">{{ clue.startTime }} — {{ clue.endTime }}</span>
              </div>
              <div class="clue-actions">
                <el-checkbox v-if="canSplit" :model-value="splitSelected.includes(clue.id)" class="split-check" @change="toggleSplit(clue.id)">拆出</el-checkbox>
                <el-button
                  size="small"
                  type="warning"
                  plain
                  :loading="jevRunning.includes(clue.id)"
                  @click="runJev(clue)"
                >
                  辅助判断
                  <span @click.stop><HelpTip text="调用 JEV 判断这条线索是否值得现场核查，给出成立概率、推荐处置和风险等级，同时刷新 AI 法规研判。结果只作辅助，确认或撤销仍由审核人决定。" /></span>
                </el-button>
                <el-button v-if="canConfirm(clue)" size="small" type="primary" plain @click="confirmClue(clue)">
                  确认线索
                  <span @click.stop><HelpTip text="审核人员认定线索有效并进入处置流程，是生成核查任务前的必经步骤。" /></span>
                </el-button>
                <el-button v-if="canCreateTask(clue)" size="small" type="primary" @click="createTask(clue)">
                  生成任务
                  <span @click.stop><HelpTip text="为该线索生成一条核查任务并写入下发队列（outbox），随后可下发到移动端。" /></span>
                </el-button>
                <el-button v-if="can('task:manage') && taskForClue(clue)?.status === 'PENDING_DISPATCH'" size="small" type="success" @click="dispatchTask(taskForClue(clue))">
                  下发
                  <span @click.stop><HelpTip text="把任务推送到移动 H5 / Android 现场端；先写入 outbox 再推送，失败会自动重试。" /></span>
                </el-button>
              </div>
            </div>

            <div class="evidence-grid">
              <div class="evidence-box">
                <div class="label">触发证据</div>
                <div class="metric-row">
                  <span>
                    触发值 <HelpTip text="触发值是规则比较的实测值；阈值是比较基准，标准限值来自排放标准，用于判断是否超标。" />
                    <b>{{ fmtNum(clue.triggerValue) }}</b>
                  </span>
                  <span>阈值 <b>{{ fmtNum(clue.thresholdValue) }}</b></span>
                  <span>可信度 <b>{{ clue.credibility }}</b></span>
                </div>
                <ul class="evidence-values">
                  <li v-for="v in (clue.evidence?.values || [])" :key="v">{{ v }}</li>
                </ul>
              </div>
              <div class="ai-box" :class="{ refusal: clue.ai?.refusal }">
                <div class="label">
                  <span>AI 辅助研判 <HelpTip text="检索法规条款并生成解释、核查建议和不确定性；只作辅助，不替代人工确认。" /></span>
                  <span v-if="clue.ai" class="ai-model">{{ clue.ai.model }} · {{ clue.ai.promptVersion }}</span>
                </div>
                <template v-if="clue.ai">
                  <div v-if="clue.ai.refusal" class="refusal-banner">
                    <el-icon><CircleClose /></el-icon>
                    <span>未检索到可引用条款，AI 已拒答；请人工补充依据后再研判。</span>
                    <HelpTip text="拒答：知识库没有检索到对应法规条款时不生成确定结论，需人工补充依据后再研判。" />
                  </div>
                  <p class="ai-summary">{{ clue.ai.content?.explanation }}</p>
                  <JevResult v-if="clue.ai.content?.jev" :jev="clue.ai.content.jev" :fresh="jevFresh === clue.id" />
                  <div v-if="(clue.ai.citations || []).length" class="suggest-title" style="margin-top:9px">
                    引用条款 <HelpTip text="AI 结论所依据的法规条款与原文摘录；没有可引用条款时会标记为拒答并降低可信度。" />
                  </div>
                  <div class="ai-citations">
                    <div v-for="c in clue.ai.citations" :key="c.id" class="citation">
                      <div class="citation-head">
                        <b>{{ c.law }}</b>
                        <span>{{ c.clause }} · 生效 {{ c.effectiveDate }}</span>
                      </div>
                      <p>{{ c.quote }}</p>
                    </div>
                  </div>
                  <div v-if="(clue.ai.content?.suggestions || []).length" class="suggestions">
                    <div class="suggest-title">建议核查 <HelpTip text="AI 给出的现场核查步骤，供派单和取证参考；需结合现场实际情况判断。" /></div>
                    <ul><li v-for="s in clue.ai.content.suggestions" :key="s">{{ s }}</li></ul>
                  </div>
                  <div class="uncertainty">
                    <span>不确定性 <HelpTip text="模型对本次结论不确定的部分，提示人工重点核实，不代表结论无效。" /></span>
                    {{ clue.ai.content?.uncertainty }}
                  </div>
                  <div class="ai-foot">
                    <span>置信度 {{ Math.round((clue.ai.confidence || 0) * 100) }}%</span>
                    <span v-if="clue.ai.refusal" class="red">无依据拒答</span>
                  </div>
                </template>
                <div v-else class="empty-ai">
                  <el-icon><MagicStick /></el-icon>
                  <span>尚未生成 AI 研判</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="(detail.tasks || []).length" class="section">
          <div class="section-head"><h3>核查任务</h3><span class="muted tiny">{{ detail.tasks.length }} 个</span></div>
          <div v-for="task in detail.tasks" :key="task.id" class="task-strip">
            <div>
              <b>{{ task.taskNo }}</b>
              <span>{{ task.assignee }} · {{ statusMeta(task.status).label }}</span>
            </div>
            <div class="task-strip-actions">
              <el-button v-if="can('task:manage') && task.status === 'PENDING_DISPATCH'" size="small" type="success" @click="dispatchTask(task)">下发</el-button>
              <el-button size="small" @click="router.push('/tasks')">去任务中心</el-button>
            </div>
          </div>
        </div>
      </div>
      <div v-else class="empty-block"><el-icon><Loading /></el-icon><span>正在加载事件详情</span></div>
    </el-drawer>

    <el-dialog v-model="manualVisible" title="手工新增线索" width="640px" top="7vh" class="manual-dialog" destroy-on-close>
      <div class="manual-tip">
        <el-icon><InfoFilled /></el-icon>
        <span>人工线索与每日自动线索进入同一证据池，参与事件聚合和风险计算。严重度默认为低，可信度 65，可继续补充 AI 研判或人工确认。</span>
      </div>
      <el-form label-position="top" class="manual-form">
        <el-form-item label="监管企业" required>
          <el-select v-model="manual.enterpriseId" filterable placeholder="请选择企业" style="width:100%" @change="onManualEnterprise">
            <el-option v-for="item in enterprises" :key="item.id" :label="`${item.name} · ${item.region}`" :value="item.id" />
          </el-select>
        </el-form-item>
        <div class="manual-grid">
          <el-form-item label="监测点" required>
            <el-select v-model="manual.pointId" placeholder="请选择监测点" style="width:100%" @change="onManualPoint">
              <el-option v-for="item in manualPoints" :key="item.id" :label="item.pointName" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="污染物" required>
            <el-select v-model="manual.pollutantCode" placeholder="请选择污染物" :disabled="!manualPollutants.length" style="width:100%">
              <el-option v-for="item in manualPollutants" :key="item.code" :label="`${item.name} (${item.code})`" :value="item.code" />
            </el-select>
          </el-form-item>
        </div>
        <div v-if="manual.pointId && !manualPollutants.length" class="manual-empty-tip">
          该监测点尚未维护监测污染物，暂不能创建人工线索。
        </div>
        <el-form-item label="异常时段" required>
          <el-date-picker v-model="manual.range" type="datetimerange" value-format="YYYY-MM-DD HH:mm"
            range-separator="至" start-placeholder="开始时间" end-placeholder="结束时间" :clearable="false" style="width:100%" />
        </el-form-item>
        <el-form-item label="线索描述" required>
          <el-input v-model="manual.description" type="textarea" :rows="3" maxlength="200" show-word-limit
            placeholder="例如：现场巡查发现采样管路冷凝水，需核查数据有效性" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="manualVisible = false">取消</el-button>
        <el-button type="primary" :loading="manualSaving" @click="submitManualClue">创建线索</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, CircleCheck, CircleClose, CirclePlus, Clock, Document, Download, EditPen, Flag, InfoFilled, Loading, MagicStick, Refresh, Search, Warning } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import JevResult from '../components/JevResult.vue'
import { can } from '../store'
import { downloadCsv } from '../utils/exportCsv'
import { fmtNum, priorityMeta, severityMeta, statusMeta } from '../utils/labels'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const events = ref([])
const eventStats = computed(() => [
  { label: '事件总数', value: events.value.length, unit: '件', hint: '同源线索聚合', icon: Warning, tone: 'navy' },
  { label: 'P1 紧急', value: events.value.filter((item) => item.priority === 'P1').length, unit: '件', hint: '需优先处置', icon: Flag, tone: 'red' },
  { label: '待复核', value: events.value.filter((item) => item.status === 'PENDING').length, unit: '件', hint: '等待人工研判', icon: Clock, tone: 'amber' },
  { label: '已闭环', value: events.value.filter((item) => item.status === 'CLOSED').length, unit: '件', hint: '事件流程结束', icon: CircleCheck, tone: 'green' }
])

const p1Count = computed(() => events.value.filter((item) => item.priority === 'P1').length)

const quickStatusTabs = [
  { label: '全部', value: '' },
  { label: '待复核', value: 'PENDING' },
  { label: '已确认', value: 'CONFIRMED' },
  { label: '已下发', value: 'DISPATCHED' },
  { label: '已反馈', value: 'FEEDBACK' },
  { label: '已关闭', value: 'CLOSED' }
]

function clearEnterpriseFilter() {
  filters.enterpriseId = ''
  load()
}
const drawer = ref(false)
const detail = ref(null)
const filters = reactive({
  keyword: String(route.query.keyword || ''),
  status: String(route.query.status || ''),
  priority: String(route.query.priority || ''),
  enterpriseId: String(route.query.enterpriseId || '')
})
const selectedEvents = ref([])
const batchRunning = ref(false)
const splitSelected = ref([])
const jevRunning = ref([])
const jevFresh = ref(null)
const canSplit = computed(() => can('event:review') && (detail.value?.clues?.length || 0) > 1)

const enterprises = ref([])
const manualVisible = ref(false)
const manualSaving = ref(false)
const manualPoints = ref([])
const manualPollutants = ref([])
const manual = reactive({
  enterpriseId: '',
  pointId: '',
  pollutantCode: '',
  range: [],
  description: ''
})

const statusOptions = [
  { label: '待复核', value: 'PENDING' },
  { label: '已确认', value: 'CONFIRMED' },
  { label: '已下发', value: 'DISPATCHED' },
  { label: '执行中', value: 'IN_PROGRESS' },
  { label: '已反馈', value: 'FEEDBACK' },
  { label: '已关闭', value: 'CLOSED' }
]

function credColor(value) {
  const n = Number(value || 0)
  if (n >= 75) return '#16a34a'
  if (n >= 50) return '#f59e0b'
  return '#ef4444'
}

function canConfirm(clue) {
  return can('event:review') && clue.status === 'PENDING'
}

function canCreateTask(clue) {
  return can('task:manage') && clue.status === 'CONFIRMED' && !taskForClue(clue)
}

function taskForClue(clue) {
  return (detail.value?.tasks || []).find((t) => String(t.clueId) === String(clue.id))
}

async function load() {
  loading.value = true
  try {
    const { data } = await api.get('/events', { params: filters })
    events.value = data
  } finally {
    loading.value = false
  }
}

async function onSelectionChange(rows) {
  selectedEvents.value = rows
}

function onRowClick(row, column) {
  if (column?.type === 'selection') return
  openDrawer(row)
}

async function openDrawer(row) {
  if (!row?.id) return
  drawer.value = true
  detail.value = null
  splitSelected.value = []
  try {
    const { data } = await api.get(`/events/${row.id}`)
    detail.value = data
  } catch {
    drawer.value = false
    ElMessage.error('加载事件详情失败')
  }
}

function toggleSplit(id) {
  const index = splitSelected.value.indexOf(id)
  if (index >= 0) splitSelected.value.splice(index, 1)
  else splitSelected.value.push(id)
}

async function splitSelectedClues() {
  if (!detail.value || !splitSelected.value.length) return
  const sourceId = detail.value.event.id
  await api.post(`/events/${sourceId}/split`, { clueIds: splitSelected.value })
  ElMessage.success('已拆分出新事件。可在列表中选中两个事件再合并。')
  splitSelected.value = []
  drawer.value = false
  detail.value = null
  await load()
}

async function mergeSelected() {
  if (selectedEvents.value.length < 2) return
  const ids = selectedEvents.value.map((x) => x.id)
  const { data } = await api.post('/events/merge', { eventIds: ids })
  ElMessage.success('事件已合并')
  selectedEvents.value = []
  if (drawer.value && detail.value?.event?.id === data.event?.id) {
    detail.value = data
  }
  await load()
}

async function runBatchAction(action) {
  if (!selectedEvents.value.length) return
  batchRunning.value = true
  try {
    const eventIds = selectedEvents.value.map((x) => x.id)
    const { data } = await api.post('/events/batch-action', { action, eventIds })
    const label = action === 'ai-assess' ? 'AI/JEV 研判' : '审核确认'
    ElMessage.success(`批量${label}完成：处理 ${data.processedEvents} 个事件、${data.processedClues} 条线索`)
    selectedEvents.value = []
    await load()
  } finally {
    batchRunning.value = false
  }
}

function exportEvents() {
  downloadCsv(
    `异常事件台账-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { label: '事件号', key: 'eventNo' },
      { label: '优先级', key: 'priority' },
      { label: '事件标题', key: 'title' },
      { label: '企业名称', key: 'enterpriseName' },
      { label: '监测点', key: 'pointName' },
      { label: '污染物', key: 'pollutantName' },
      { label: '状态', get: (r) => statusMeta(r.status).label },
      { label: '最高严重度', get: (r) => severityMeta(r.maxSeverity).label },
      { label: '可信度', key: 'credibility' },
      { label: '线索数', key: 'clueCount' },
      { label: '开始时间', key: 'startTime' },
      { label: '结束时间', key: 'endTime' }
    ],
    events.value
  )
}

async function generateReport() {
  if (!detail.value) return
  const { data } = await api.post(`/events/${detail.value.event.id}/report`)
  ElMessage.success(`报告 ${data.reportNo} 已生成`)
  router.push(`/reports/${data.id}`)
}

function openEvent(row) {
  router.push(`/events/${row.id}`)
}

async function refreshDetail() {
  if (!detail.value) return
  const { data } = await api.get(`/events/${detail.value.event.id}`)
  detail.value = data
  await load()
}

async function confirmClue(clue) {
  await api.post(`/clues/${clue.id}/confirm`, { status: 'CONFIRMED', note: '审核通过，转入核查' })
  ElMessage.success('线索已确认')
  await refreshDetail()
}

async function createTask(clue) {
  const { data } = await api.post('/inspection-tasks', { clueId: clue.id })
  ElMessage.success(`任务已生成：${data.taskNo}`)
  await refreshDetail()
}

async function dispatchTask(task) {
  await api.post(`/inspection-tasks/${task.id}/dispatch`)
  ElMessage.success('任务已下发到移动端')
  await refreshDetail()
}

async function runJev(clue) {
  if (jevRunning.value.includes(clue.id)) return
  jevRunning.value = [...jevRunning.value, clue.id]
  try {
    const { data } = await api.post(`/clues/${clue.id}/ai-assessment`)
    const jev = data.assessment?.jev
    if (jev?.engine === 'unavailable') {
      ElMessage.warning('辅助判断已执行，但 JEV 不可用，已跳过量化判断')
    } else {
      ElMessage.success(
        `辅助判断完成：成立概率 ${jevPct(jev?.risk?.probability)}% · ${jev?.routing === 'auto' ? '可自动流转' : '建议人工复核'}`
      )
    }
    await refreshDetail()
    jevFresh.value = clue.id
    window.setTimeout(() => {
      if (jevFresh.value === clue.id) jevFresh.value = null
    }, 2600)
  } catch (error) {
    ElMessage.error('辅助判断失败，请稍后重试')
  } finally {
    jevRunning.value = jevRunning.value.filter((id) => id !== clue.id)
  }
}

function jevPct(value) {
  return Math.round((Number(value) || 0) * 100)
}

function pad2(n) {
  return String(n).padStart(2, '0')
}

function fmtLocalTime(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function defaultManualRange() {
  const end = new Date()
  const start = new Date(end.getTime() - 2 * 60 * 60 * 1000)
  return [fmtLocalTime(start), fmtLocalTime(end)]
}

async function loadEnterprises() {
  if (enterprises.value.length) return
  const { data } = await api.get('/enterprises')
  enterprises.value = Array.isArray(data) ? data : []
}

async function onManualEnterprise() {
  manual.pointId = ''
  manual.pollutantCode = ''
  manualPoints.value = []
  manualPollutants.value = []
  if (!manual.enterpriseId) return
  const { data } = await api.get(`/enterprises/${manual.enterpriseId}/profile`)
  manualPoints.value = data.points || []
  if (!manualPoints.value.length) return
  manual.pointId = manualPoints.value[0].id
  await onManualPoint()
}

async function onManualPoint() {
  manual.pollutantCode = ''
  manualPollutants.value = []
  if (!manual.enterpriseId || !manual.pointId) return
  const { data } = await api.get('/monitoring/trend', {
    params: { enterpriseId: manual.enterpriseId, pointId: manual.pointId, hours: 24 }
  })
  manualPollutants.value = data.pollutants || []
  manual.pollutantCode = manualPollutants.value[0]?.code || ''
}

async function openManual() {
  await loadEnterprises()
  manual.enterpriseId = enterprises.value[0]?.id || ''
  manual.pointId = ''
  manual.pollutantCode = ''
  manual.range = defaultManualRange()
  manual.description = ''
  manualVisible.value = true
  if (manual.enterpriseId) await onManualEnterprise()
}

async function submitManualClue() {
  if (!manual.enterpriseId || !manual.pointId || !manual.pollutantCode || !manual.range?.length) {
    ElMessage.warning('请选择企业、监测点、污染物和异常时段')
    return
  }
  if (!manual.description.trim()) {
    ElMessage.warning('请填写线索描述')
    return
  }
  manualSaving.value = true
  try {
    const { data } = await api.post('/clues/manual', {
      enterpriseId: manual.enterpriseId,
      pointId: manual.pointId,
      pollutantCode: manual.pollutantCode,
      startTime: manual.range[0],
      endTime: manual.range[1],
      description: manual.description.trim()
    })
    ElMessage.success(`人工线索 ${data.clueNo} 已创建，并进入事件聚合`)
    manualVisible.value = false
    await load()
    if (data.eventId) {
      const eventRes = await api.get(`/events/${data.eventId}`)
      detail.value = eventRes.data
      drawer.value = true
    }
  } finally {
    manualSaving.value = false
  }
}

let keywordTimer = null
watch(() => filters.keyword, () => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(load, 220)
})
watch(() => [filters.status, filters.priority], load)

onMounted(async () => {
  await Promise.all([load(), loadEnterprises()])
  if (route.query.id) {
    router.replace(`/events/${route.query.id}`)
  }
})
</script>

<style scoped>
.toolbar-card { margin-bottom: 14px; padding: 12px 16px; }
.toolbar-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.toolbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.p1-toggle {
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #ffffff;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s ease;
}
.p1-toggle:hover { border-color: #fca5a5; color: #b91c1c; background: #fef2f2; }
.p1-toggle.active { border-color: #dc2626; background: #fef2f2; color: #b91c1c; font-weight: 600; }

.event-no { font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; color: var(--muted); }
.event-cell { display: flex; align-items: center; gap: 10px; }
.priority-mark {
  width: 34px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; flex-shrink: 0;
  background: #f1f5f9; color: #475569;
}
.priority-mark.p1 { background: #fef2f2; color: #b91c1c; }
.priority-mark.p2 { background: #fffbeb; color: #b45309; }
.priority-mark.p3 { background: #eff6ff; color: #1d4ed8; }
.event-title { font-size: 13.5px; font-weight: 650; color: var(--ink); line-height: 1.35; }
.event-sub { margin-top: 3px; font-size: 12px; color: var(--muted); }
.cred-bar { display: flex; align-items: center; gap: 8px; }
.cred-bar .el-progress { flex: 1; }
.cred-bar span { width: 26px; font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-align: right; font-variant-numeric: tabular-nums; }
.clue-count-text { font-size: 13px; color: var(--ink-2); font-variant-numeric: tabular-nums; }

.drawer-body { padding: 4px 4px 24px; }
.drawer-head { padding: 18px 20px; border: 1px solid var(--line); border-radius: 12px; background: #f8fafc; color: var(--ink); }
.drawer-title-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.drawer-no { font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; color: var(--muted); }
.drawer-head-btns { margin-left: auto; display: flex; gap: 6px; }
.drawer-head h2 { margin: 12px 0 6px; color: var(--ink); font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
.drawer-head p { margin: 0; font-size: 13px; color: var(--muted); }
.drawer-meta { display: flex; flex-wrap: wrap; gap: 12px 22px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.drawer-meta span { font-size: 12.5px; color: var(--muted); display: flex; gap: 6px; }
.drawer-meta b { color: var(--ink); font-weight: 600; }

.section { margin-top: 20px; }
.section-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
.section-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.split-check { margin-right: 2px; }
.split-check :deep(.el-checkbox__label) { font-size: 12px; color: var(--muted); }
.section-head h3 { margin: 0; font-size: 15px; font-weight: 650; }
.clue-card { border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; background: #ffffff; }
.clue-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.clue-title { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.clue-time { font-size: 12px; color: var(--muted); }
.clue-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.evidence-grid { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 12px; margin-top: 12px; }
.evidence-box, .ai-box { background: #f8fafc; border: 1px solid var(--line-soft); border-radius: 10px; padding: 12px 14px; min-width: 0; }
.ai-box { background: #f0fdfa; border-color: #ccfbf1; }
.ai-box.refusal { background: #fffbeb; border-color: #fde68a; }
.label { font-size: 12px; font-weight: 650; color: var(--ink-2); display: flex; justify-content: space-between; gap: 8px; }
.ai-model { font-weight: 400; color: var(--muted); font-size: 12px; }
.metric-row { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; font-size: 12.5px; color: var(--muted); }
.metric-row b { color: var(--ink); font-size: 14px; margin-left: 4px; font-variant-numeric: tabular-nums; }
.evidence-values { margin: 10px 0 0; padding-left: 16px; font-size: 12.5px; line-height: 1.75; color: var(--ink-2); max-height: 160px; overflow: auto; }
.refusal-banner { margin-top: 10px; display: flex; gap: 7px; align-items: center; padding: 8px 10px; border-radius: 8px; background: #fef3c7; color: #b45309; font-size: 12.5px; }
.ai-summary { margin: 10px 0 0; font-size: 13px; line-height: 1.75; color: var(--ink-2); }
.ai-citations { margin-top: 10px; display: flex; flex-direction: column; gap: 8px; }
.citation { border-left: 2px solid var(--teal); padding: 4px 0 4px 10px; }
.citation-head { display: flex; flex-direction: column; gap: 2px; }
.citation-head b { font-size: 12.5px; color: var(--ink); }
.citation-head span { font-size: 12px; color: var(--muted); }
.citation p { margin: 4px 0 0; font-size: 12px; line-height: 1.65; color: var(--ink-2); }
.suggestions { margin-top: 10px; }
.suggest-title { font-size: 12.5px; font-weight: 650; color: var(--ink); }
.suggestions ul { margin: 4px 0 0; padding-left: 16px; font-size: 12.5px; line-height: 1.75; color: var(--ink-2); }
.uncertainty { margin-top: 10px; font-size: 12px; color: #92400e; background: #fffbeb; border-radius: 6px; padding: 8px 10px; line-height: 1.6; }
.ai-foot { display: flex; justify-content: space-between; margin-top: 10px; font-size: 12px; color: var(--muted); }
.ai-foot .red { color: #dc2626; font-weight: 600; }
.empty-ai { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 110px; color: var(--muted); gap: 8px; font-size: 13px; }
.empty-ai .el-icon { font-size: 24px; color: #94a3b8; }
.task-strip { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 11px 14px; border: 1px solid var(--line); border-radius: 10px; margin-bottom: 8px; background: #ffffff; }
.task-strip b { font-size: 13px; color: var(--ink); display: block; }
.task-strip span { font-size: 12px; color: var(--muted); display: block; margin-top: 3px; }
.task-strip-actions { display: flex; gap: 6px; }
.manual-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 5px;
  background: #fffbeb;
  color: #b45309;
  font-size: 12px;
  font-weight: 600;
}
.manual-tip {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 15px;
  border: 1px solid #ccfbf1;
  border-radius: 10px;
  background: #f0fdfa;
  color: #115e59;
  font-size: 12.5px;
  line-height: 1.65;
}
.manual-tip .el-icon { margin-top: 2px; color: var(--teal); flex-shrink: 0; }
.manual-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.manual-form :deep(.el-form-item) { margin-bottom: 14px; }
.manual-form :deep(.el-form-item__label) { padding-bottom: 5px; font-size: 13px; color: var(--ink-2); }
.manual-empty-tip {
  margin: -4px 0 12px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fffbeb;
  color: #b45309;
  font-size: 12.5px;
  line-height: 1.6;
}
@media (max-width: 700px) {
  .manual-grid { grid-template-columns: 1fr; gap: 0; }
}
@media (max-width: 900px) {
  .evidence-grid { grid-template-columns: 1fr; }
  :deep(.el-drawer) { width: 100% !important; }
}
:deep(.el-table__row) { cursor: pointer; }

@media (max-width: 1400px) {
  .events-head { flex-wrap: wrap; }
  .events-head .page-actions { width: 100%; justify-content: flex-start; }
}
</style>
