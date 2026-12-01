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
        <router-link to="/reports"><el-button><el-icon><Document /></el-icon> 报告库</el-button></router-link>
        <el-button :disabled="selectedEvents.length < 2" @click="mergeSelected">
          合并选中{{ selectedEvents.length ? ` (${selectedEvents.length})` : '' }}
        </el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="guide-bar">
      <div class="guide-main">
        <span class="guide-kicker">下一步建议</span>
        <b>{{ eventGuide.title }}</b>
        <p>{{ eventGuide.desc }}</p>
      </div>
      <div class="guide-actions">
        <el-button type="primary" @click="focusGuide">{{ eventGuide.action }}</el-button>
        <span class="guide-note">{{ pendingCount }} 件待复核 · {{ p1PendingCount }} 件 P1</span>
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

    <div class="card card-pad" style="margin-bottom:18px">
      <div class="filter-bar" style="margin-bottom:0">
        <el-input v-model="filters.keyword" placeholder="搜索事件 / 企业" clearable :prefix-icon="Search" @keyup.enter="load" />
        <el-select v-model="filters.status" placeholder="全部状态" clearable>
          <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value" />
        </el-select>
        <el-select v-model="filters.priority" placeholder="全部优先级" clearable>
          <el-option label="P1 紧急" value="P1" />
          <el-option label="P2 关注" value="P2" />
          <el-option label="P3 常规" value="P3" />
        </el-select>
        <HelpTip text="P1/P2/P3 是事件处置排序，综合最高严重度、可信度和企业风险计算；P1 表示需要优先处置。" />
        <el-input v-if="filters.enterpriseId" :model-value="filters.enterpriseId" disabled style="width:150px" />
        <el-button type="primary" @click="load">查询</el-button>
        <div class="grow"></div>
        <span class="tiny muted">按优先级与时间排序</span>
      </div>
    </div>

    <div class="card">
      <el-table :data="events" v-loading="loading" style="width:100%" @row-click="onRowClick" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="44" />
        <el-table-column label="事件号" width="120">
          <template #default="{ row }"><span class="event-no">{{ row.eventNo }}</span></template>
        </el-table-column>
        <el-table-column label="事件" min-width="250">
          <template #header>
            事件
            <HelpTip text="同一企业、排口、污染物在相邻时段的多条线索聚合结果，是研判、派单和关闭的对象。左侧 P1/P2/P3 为处置排序；右侧「严重度」只反映单条线索的规则等级。" />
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
        <el-table-column label="状态" width="92">
          <template #header>状态 <HelpTip text="事件状态：待复核 → 已确认 → 已下发 → 执行中 → 已反馈 → 已关闭，与线索状态分开维护。" /></template>
          <template #default="{ row }"><el-tag :type="statusMeta(row.status).type" size="small">{{ statusMeta(row.status).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="严重度" width="80">
          <template #default="{ row }"><el-tag :type="severityMeta(row.maxSeverity).type" size="small" effect="plain">{{ severityMeta(row.maxSeverity).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="可信度" width="136">
          <template #header>可信度 <HelpTip text="0–100 分，由证据完整度、规则命中强度、AI 引用覆盖和历史命中综合计算，越高越值得优先核实。" /></template>
          <template #default="{ row }">
            <div class="cred-bar">
              <el-progress :percentage="row.credibility || 0" :show-text="false" :stroke-width="6" :color="credColor(row.credibility)" />
              <span>{{ row.credibility || 0 }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="证据" width="76" align="center">
          <template #default="{ row }"><span class="soft-pill">{{ row.clueCount }} 条</span></template>
        </el-table-column>
        <el-table-column prop="startTime" label="时间" width="116" />
        <el-table-column label="" width="76" align="right" fixed="right">
          <template #default="{ row }"><el-button link type="primary" @click.stop="openEvent(row)">研判 <el-icon><ArrowRight /></el-icon></el-button></template>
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
            <span class="soft-pill">{{ detail.event.eventNo }}</span>
            <el-button class="report-btn" size="small" type="primary" plain @click="generateReport">
              <el-icon><Document /></el-icon> 生成核查报告
            </el-button>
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
import { ArrowRight, CircleCheck, CircleClose, CirclePlus, Clock, Document, EditPen, Flag, InfoFilled, Loading, MagicStick, Refresh, Search, Warning } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import JevResult from '../components/JevResult.vue'
import { can } from '../store'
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

const pendingCount = computed(() => events.value.filter((item) => item.status === 'PENDING').length)
const p1PendingCount = computed(() => events.value.filter((item) => item.status === 'PENDING' && item.priority === 'P1').length)

const eventGuide = computed(() => {
  if (p1PendingCount.value) {
    return {
      title: `先研判 ${p1PendingCount.value} 件 P1 紧急事件`,
      desc: 'P1 事件已按紧急度置顶，先打开证据链与 AI 依据，再决定下发核查或关闭。',
      action: '筛选 P1 待复核'
    }
  }
  if (pendingCount.value) {
    return {
      title: `还有 ${pendingCount.value} 件事件等待人工复核`,
      desc: '按优先级从上往下处理，打开详情即可查看证据链、AI 建议和关联线索。',
      action: '筛选待复核'
    }
  }
  return {
    title: '当前没有待复核事件',
    desc: '可以按企业、状态或优先级检索历史事件，或从左侧导航进入任务与报告继续处理。',
    action: '查看全部事件'
  }
})

function focusGuide() {
  if (p1PendingCount.value) {
    filters.status = 'PENDING'
    filters.priority = 'P1'
  } else if (pendingCount.value) {
    filters.status = 'PENDING'
    filters.priority = ''
  } else {
    filters.status = ''
    filters.priority = ''
  }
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
  openEvent(row)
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

async function generateReport() {
  if (!detail.value) return
  const { data } = await api.post(`/events/${detail.value.event.id}/report`)
  ElMessage.success(`报告 ${data.reportNo} 已生成`)
  window.open(`/reports/${data.id}`, '_blank')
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

watch(() => [filters.status, filters.priority], load)

onMounted(async () => {
  await Promise.all([load(), loadEnterprises()])
  if (route.query.id) {
    router.replace(`/events/${route.query.id}`)
  }
})
</script>

<style scoped>
.event-no { font-family: "Cascadia Code", Consolas, monospace; font-size: 9px; color: #7d8da2; }
.event-cell { display: flex; align-items: center; gap: 11px; }
.priority-mark {
  width: 36px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center;
  font-size: 10px; font-weight: 800; letter-spacing: 0.4px; flex-shrink: 0;
  background: #f2f6fb; color: #7d8da2;
}
.priority-mark.p1 { background: #f9e9e7; color: #a73832; }
.priority-mark.p2 { background: #faf1df; color: #8d5a0b; }
.priority-mark.p3 { background: #eaf1f7; color: #386b99; }
.event-title { font-size: 13px; font-weight: 700; color: var(--ink); }
.event-sub { margin-top: 4px; font-size: 10px; color: var(--muted); }
.cred-bar { display: flex; align-items: center; gap: 7px; }
.cred-bar .el-progress { flex: 1; }
.cred-bar span { width: 22px; font-size: 11px; color: var(--muted); text-align: right; }
.drawer-body { padding: 6px 4px 24px; }
.drawer-head { padding: 17px 18px; border: 1px solid var(--line); border-radius: 11px; background: #f7f9f9; color: var(--ink); }
.drawer-title-row { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
.report-btn { margin-left: auto; background: #fff; border-color: var(--line); color: var(--ink-2); }
.drawer-head h2 { margin: 13px 0 6px; color: var(--ink); font-size: 22px; letter-spacing: -0.3px; }
.drawer-head p { margin: 0; font-size: 12px; color: var(--muted); }
.drawer-meta { display: flex; flex-wrap: wrap; gap: 14px 22px; margin-top: 14px; padding-top: 11px; border-top: 1px solid var(--line); }
.drawer-meta span { font-size: 10px; color: var(--muted); display: flex; gap: 6px; }
.drawer-meta b { color: var(--ink); font-weight: 650; }
.section { margin-top: 20px; }
.section-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 11px; }
.section-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.split-check { margin-right: 2px; }
.split-check :deep(.el-checkbox__label) { font-size: 10px; color: #6b7d92; }
.section-head h3 { margin: 0; font-size: 14px; }
.clue-card { border: 1px solid var(--line); border-radius: 15px; padding: 14px; margin-bottom: 12px; background: #fff; }
.clue-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.clue-title { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.clue-time { font-size: 10px; color: var(--muted); }
.clue-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.evidence-grid { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 11px; margin-top: 12px; }
.evidence-box, .ai-box { background: #f9fcfe; border: 1px solid #eef5fa; border-radius: 12px; padding: 12px; min-width: 0; }
.ai-box { background: #f6fdfb; }
.ai-box.refusal { background: #fffbf5; border-color: #fde9c8; }
.label { font-size: 10px; font-weight: 700; color: var(--muted); letter-spacing: 0.4px; display: flex; justify-content: space-between; gap: 8px; }
.ai-model { font-weight: 400; color: #9aa8bb; }
.metric-row { display: flex; gap: 13px; flex-wrap: wrap; margin-top: 9px; font-size: 10px; color: var(--muted); }
.metric-row b { color: var(--ink); font-size: 13px; margin-left: 3px; }
.evidence-values { margin: 9px 0 0; padding-left: 15px; font-size: 10px; line-height: 1.85; color: #5c6f84; max-height: 150px; overflow: auto; }
.refusal-banner { margin-top: 9px; display: flex; gap: 7px; align-items: center; padding: 8px 10px; border-radius: 8px; background: #fff3e0; color: #b45309; font-size: 10px; }
.ai-summary { margin: 9px 0 0; font-size: 11px; line-height: 1.8; color: #496174; }
.ai-citations { margin-top: 9px; display: flex; flex-direction: column; gap: 7px; }
.citation { border-left: 2px solid var(--teal); padding: 4px 0 4px 9px; }
.citation-head { display: flex; flex-direction: column; gap: 2px; }
.citation-head b { font-size: 10px; color: #24465b; }
.citation-head span { font-size: 9px; color: #8a99ad; }
.citation p { margin: 4px 0 0; font-size: 9px; line-height: 1.7; color: #6a7d90; max-height: 62px; overflow: hidden; }
.suggestions { margin-top: 9px; }
.suggest-title { font-size: 10px; font-weight: 700; color: #2c5364; }
.suggestions ul { margin: 4px 0 0; padding-left: 15px; font-size: 9px; line-height: 1.8; color: #5c7286; }
.uncertainty { margin-top: 8px; font-size: 9px; color: #8b7d61; background: #fffaf0; border-radius: 6px; padding: 6px 8px; line-height: 1.6; }
.ai-foot { display: flex; justify-content: space-between; margin-top: 8px; font-size: 9px; color: #8a99ad; }
.ai-foot .red { color: #dc2626; }
.empty-ai { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 110px; color: #9aa8bb; gap: 7px; font-size: 10px; }
.empty-ai .el-icon { font-size: 24px; color: #b9c8d8; }
.task-strip { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 11px; margin-bottom: 7px; background: #fbfdff; }
.task-strip b { font-size: 11px; color: var(--ink); display: block; }
.task-strip span { font-size: 9px; color: var(--muted); display: block; margin-top: 3px; }
.task-strip-actions { display: flex; gap: 6px; }
.manual-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 5px;
  background: #fff7e8;
  color: #b45309;
  font-size: 8px;
  font-weight: 600;
}
.manual-tip {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 10px 12px;
  margin-bottom: 15px;
  border: 1px solid #e3f2ee;
  border-radius: 10px;
  background: #f2fbf9;
  color: #4c7b74;
  font-size: 10px;
  line-height: 1.7;
}
.manual-tip .el-icon { margin-top: 2px; color: var(--teal-dark); flex-shrink: 0; }
.manual-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.manual-form :deep(.el-form-item) { margin-bottom: 14px; }
.manual-form :deep(.el-form-item__label) { padding-bottom: 5px; font-size: 11px; color: #506b7f; }
.manual-empty-tip {
  margin: -4px 0 12px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fffaf0;
  color: #a36a26;
  font-size: 10px;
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
