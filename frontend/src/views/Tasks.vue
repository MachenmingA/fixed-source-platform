<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">核查任务</h1>
        <p class="page-sub">任务下发、现场反馈、SLA 督办和闭环审核</p>
      </div>
      <div class="page-actions">
        <div v-if="stats.overdue" class="soft-pill red">
          超时 {{ stats.overdue }}
          <HelpTip text="已超过 SLA 时限仍未反馈的任务数，需优先督办。" />
        </div>
        <el-button
          v-if="can('task:manage') && stats.overdue > 0"
          type="warning"
          plain
          :loading="batchUrging"
          @click="batchUrgeOverdue"
        >
          <el-icon><Bell /></el-icon> 一键催办超时 ({{ stats.overdue }})
        </el-button>
        <el-button @click="exportTasks"><el-icon><Download /></el-icon> 导出 CSV</el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="task-flow">
      <div class="flow-steps">
        <button
          v-for="(step, index) in flowSteps"
          :key="step.label"
          type="button"
          class="flow-step"
          :class="[`tone-${step.tone}`, { active: filters.status === step.filterValue && !onlyOverdue }]"
          @click="selectFlowStep(step.filterValue)"
        >
          <span class="flow-icon"><el-icon><component :is="step.icon" /></el-icon></span>
          <div class="flow-copy">
            <span>{{ step.label }}</span>
            <b>{{ step.value }}<small>件</small></b>
            <em>{{ step.hint }}</em>
          </div>
          <span class="flow-no">{{ String(index + 1).padStart(2, '0') }}</span>
        </button>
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
            :class="{ active: !onlyOverdue && filters.status === tab.value }"
            @click="selectStatusTab(tab.value)"
          >
            {{ tab.label }}
          </button>
          <button
            type="button"
            class="seg-tab"
            :class="{ active: onlyOverdue }"
            @click="toggleOverdue"
          >
            仅看超时 ({{ stats.overdue }})
          </button>
        </div>
        <div class="toolbar-right">
          <el-input
            v-model="filters.keyword"
            placeholder="实时搜索任务号 / 企业 / 标题…"
            clearable
            :prefix-icon="Search"
            style="width: 250px"
          />
        </div>
      </div>
    </div>

    <div class="card">
      <el-table :data="displayedTasks" v-loading="loading" style="width:100%" @row-click="openDetail">
        <el-table-column label="任务" min-width="280">
          <template #header>
            任务
            <HelpTip text="任务由已确认的线索生成，一个线索对应一条核查任务，是现场核查与闭环的对象。" />
          </template>
          <template #default="{ row }">
            <div class="task-cell">
              <div class="task-icon" :class="statusClass(row.status)"><el-icon><Tickets /></el-icon></div>
              <div>
                <div class="task-title">{{ row.title }}</div>
                <div class="task-sub"><span class="mono">{{ row.taskNo }}</span> · {{ row.enterpriseName }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="104">
          <template #header>状态 <HelpTip text="任务状态：待下发 → 已下发 → 执行中 → 已反馈 → 已关闭，与线索状态分开维护。" /></template>
          <template #default="{ row }"><el-tag :type="statusMeta(row.status).type" size="small">{{ statusMeta(row.status).label }}</el-tag></template>
        </el-table-column>
        <el-table-column label="执行人" width="110" prop="assignee">
          <template #header>执行人 <HelpTip text="接收并执行现场核查的人员，通过移动 H5 / Android 端接单并回传结果。" /></template>
        </el-table-column>
        <el-table-column label="截止时间" width="150">
          <template #header>截止时间 <HelpTip text="SLA 时限：从下发起要求在设定小时数内反馈，超时任务进入督办列表。" /></template>
          <template #default="{ row }">
            <div class="due" :class="{ overdue: row.slaStatus === 'OVERDUE' }">
              {{ row.dueAt || '—' }}
              <span v-if="row.slaStatus === 'OVERDUE'">已超时</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="督办" width="70" align="center">
          <template #header>督办 <HelpTip text="对超时或临近时限的任务再次提醒现场人员，并累计督办次数。" /></template>
          <template #default="{ row }"><span class="urge">{{ row.urgeCount || 0 }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="260" align="right">
          <template #default="{ row }">
            <el-button v-if="can('task:manage') && row.status === 'PENDING_DISPATCH'" size="small" type="success" @click.stop="dispatchTask(row)">
              下发
              <span @click.stop><HelpTip text="推送到移动 H5 / Android 现场端；任务先写入下发队列（outbox），失败会自动重试。" /></span>
            </el-button>
            <el-button v-if="can('task:manage') && ['DISPATCHED','IN_PROGRESS'].includes(row.status)" size="small" @click.stop="urgeTask(row)">督办</el-button>
            <el-button v-if="can('task:feedback') && ['DISPATCHED','IN_PROGRESS','FEEDBACK'].includes(row.status)" size="small" type="primary" plain @click.stop="openFeedback(row)">
              反馈
              <span @click.stop><HelpTip text="填写现场核查结果与附件即现场回执；与下发回执不一致时，会在集成对账中记为差异。" /></span>
            </el-button>
            <el-button v-if="can('task:manage') && row.status === 'FEEDBACK'" size="small" type="success" plain @click.stop="closeTask(row)">关闭</el-button>
            <el-button size="small" link @click.stop="openDetail(row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!loading && !displayedTasks.length" class="empty-block"><el-icon><Tickets /></el-icon><span>暂无符合条件的核查任务</span></div>
    </div>

    <div class="card card-pad closure-strip">
      <div class="closure-strip-left">
        <div class="closure-strip-title">
          <b>任务闭环率 {{ closureRate }}%</b>
          <span>已闭环 {{ stats.closed }} / 共 {{ taskCount }} 件 · 现场执行 {{ stats.open }} 件 · 待审核 {{ stats.feedback }} 件</span>
        </div>
        <el-progress :percentage="closureRate" :show-text="false" :stroke-width="6" color="#0f766e" style="max-width: 360px; margin-top: 8px" />
      </div>
      <div class="closure-strip-actions">
        <el-button v-if="can('mobile:task')" type="primary" plain @click="openMobile">
          <el-icon><Iphone /></el-icon> 移动 H5 核查端
        </el-button>
        <a class="apk-btn" href="/downloads/fixed-source-mobile-debug.apk" download>
          <el-icon><Download /></el-icon> 下载 Android APK
        </a>
      </div>
    </div>

    <el-drawer v-model="detailVisible" size="640px" :with-header="false" destroy-on-close>
      <div v-if="detail" class="task-detail" v-loading="detailLoading">
        <div class="detail-head">
          <div>
            <div class="detail-kicker">INSPECTION TASK</div>
            <h2>{{ detail.title }}</h2>
            <p><span class="mono">{{ detail.taskNo }}</span> · {{ detail.enterpriseName }}</p>
          </div>
          <el-tag :type="statusMeta(detail.status).type" effect="plain">{{ statusMeta(detail.status).label }}</el-tag>
        </div>

        <div class="detail-stat-grid">
          <div><span>执行人</span><b>{{ detail.assignee || '待分配' }}</b><em>SLA {{ detail.slaHours || 24 }}h</em></div>
          <div><span>截止时间</span><b :class="{ overdue: detail.status !== 'CLOSED' && isOverdue(detail.dueAt) }">{{ detail.dueAt || '—' }}</b><em>{{ detail.status === 'CLOSED' ? '已关闭' : isOverdue(detail.dueAt) ? '已超时' : '按 SLA 计算' }}</em></div>
          <div><span>督办次数</span><b>{{ detail.urgeCount || 0 }}</b><em>人工提醒现场</em></div>
          <div><span>外部单号</span><b class="mono">{{ detail.externalNo || '—' }}</b><em>移动端回执关联</em></div>
        </div>

        <div class="detail-section">
          <h3>任务时间线</h3>
          <div class="task-timeline">
            <div v-for="(step, index) in detailTimeline" :key="step.label" class="timeline-item" :class="{ done: step.done }">
              <span class="timeline-dot">{{ index + 1 }}</span>
              <div>
                <b>{{ step.label }}</b>
                <em>{{ step.time || step.hint }}</em>
              </div>
            </div>
          </div>
        </div>

        <div v-if="detail.clue" class="detail-section">
          <div class="section-title-row">
            <h3>关联线索与证据</h3>
            <el-button link type="primary" @click="goEvent">查看一案一档 <el-icon><ArrowRight /></el-icon></el-button>
          </div>
          <div class="clue-card">
            <div class="clue-top">
              <div>
                <b>{{ detail.clue.ruleCode }} · {{ detail.clue.ruleName }}</b>
                <span>{{ detail.clue.pointName }} · {{ detail.clue.pollutantName }}</span>
              </div>
              <el-tag size="small" :type="severityMeta(detail.clue.severity).type" effect="plain">{{ severityMeta(detail.clue.severity).label }}</el-tag>
            </div>
            <div class="clue-grid">
              <div><span>触发值</span><b>{{ detail.clue.triggerValue ?? '—' }}</b></div>
              <div><span>阈值</span><b>{{ detail.clue.thresholdValue ?? '—' }}</b></div>
              <div><span>可信度</span><b>{{ detail.clue.credibility ?? '—' }}</b></div>
              <div><span>AI 状态</span><b>{{ aiStatusLabel(detail.clue.aiStatus) }}</b></div>
              <div class="wide"><span>命中时段</span><b>{{ detail.clue.startTime }} — {{ detail.clue.endTime }}</b></div>
            </div>
          </div>
        </div>

        <div class="detail-section">
          <h3>现场反馈</h3>
          <div v-if="detail.feedback" class="feedback-card">
            <div class="feedback-top">
              <el-tag size="small" :type="feedbackMeta(detail.feedback.result).type" effect="plain">
                {{ feedbackMeta(detail.feedback.result).label }}
              </el-tag>
              <span>{{ detail.feedback.inspector || '—' }} · {{ detail.feedback.submittedAt }}</span>
            </div>
            <div class="feedback-row"><span>发现问题</span><p>{{ detail.feedback.problem || '—' }}</p></div>
            <div class="feedback-row"><span>处置情况</span><p>{{ detail.feedback.disposal || '—' }}</p></div>
            <div v-if="detail.feedback.watermark" class="feedback-watermark">水印：{{ detail.feedback.watermark }}</div>
            <a v-if="detail.feedback.attachmentUrl" class="attachment-link" :href="detail.feedback.attachmentUrl" target="_blank">打开现场附件</a>
          </div>
          <div v-else class="detail-empty">现场尚未提交反馈{{ detail.status === 'FEEDBACK' ? '（状态待刷新）' : '' }}</div>
        </div>

        <div class="detail-section">
          <div class="section-title-row">
            <h3>下发消息</h3>
            <el-button link type="primary" @click="goIntegration">集成对账 <el-icon><ArrowRight /></el-icon></el-button>
          </div>
          <div v-if="detailOutbox.length" class="outbox-list">
            <div v-for="msg in detailOutbox" :key="msg.id" class="outbox-row">
              <div>
                <b class="mono">{{ msg.messageNo }}</b>
                <em>{{ msg.createdAt }} · 目标 {{ msg.target }}</em>
              </div>
              <div class="outbox-side">
                <el-tag size="small" :type="msg.status === 'SENT' ? 'success' : msg.status === 'FAILED' ? 'danger' : 'warning'">{{ msg.status }}</el-tag>
                <small>重试 {{ msg.retryCount || 0 }}</small>
              </div>
            </div>
          </div>
          <div v-else class="detail-empty">该任务还没有下发消息，下发后会写入 outbox 并可追溯回执。</div>
        </div>

        <div class="detail-actions">
          <el-button @click="goEnterprise">企业画像</el-button>
          <el-button v-if="can('task:feedback') && ['DISPATCHED','IN_PROGRESS','FEEDBACK'].includes(detail.status)" type="primary" plain @click="openFeedback(detail)">填写反馈</el-button>
          <el-button v-if="can('task:manage') && detail.status === 'PENDING_DISPATCH'" type="success" @click="dispatchTask(detail)">下发任务</el-button>
          <el-button v-if="can('task:manage') && ['DISPATCHED','IN_PROGRESS'].includes(detail.status)" @click="urgeTask(detail)">督办</el-button>
          <el-button v-if="can('task:manage') && detail.status === 'FEEDBACK'" type="success" @click="closeTask(detail)">审核关闭</el-button>
        </div>
      </div>
    </el-drawer>

    <el-dialog v-model="feedbackVisible" title="现场核查反馈" width="560px" append-to-body destroy-on-close>
      <div v-if="activeTask" class="feedback-head">
        <div>
          <div class="feedback-title">{{ activeTask.title }}</div>
          <div class="feedback-sub">{{ activeTask.taskNo }} · {{ activeTask.enterpriseName }}</div>
        </div>
        <el-tag :type="statusMeta(activeTask.status).type">{{ statusMeta(activeTask.status).label }}</el-tag>
      </div>
      <el-form label-position="top">
        <el-form-item>
          <template #label>核查结果 <HelpTip text="现场核查结论；选「发现问题」需补充问题与处置情况，提交后进入待审核。" /></template>
          <el-radio-group v-model="feedback.result">
            <el-radio-button value="NORMAL">未发现问题</el-radio-button>
            <el-radio-button value="ISSUE">发现问题</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="发现问题">
          <el-input v-model="feedback.problem" type="textarea" :rows="3" placeholder="描述现场发现的问题、异常设备或记录缺失等" />
        </el-form-item>
        <el-form-item label="处置情况">
          <el-input v-model="feedback.disposal" type="textarea" :rows="3" placeholder="已采取的措施、整改要求或下一步安排" />
        </el-form-item>
        <el-form-item label="现场照片 / 附件">
          <el-upload
            action="/api/files"
            :headers="uploadHeaders"
            :show-file-list="true"
            :limit="1"
            :on-success="onUploadSuccess"
            :on-error="onUploadError"
          >
            <el-button size="small"><el-icon><Upload /></el-icon> 上传附件</el-button>
            <template #tip><div class="el-upload__tip">支持 jpg/png/webp/pdf，附件会记录文件标识与校验信息</div></template>
          </el-upload>
          <div v-if="feedback.attachmentUrl" class="uploaded">已上传：{{ feedback.attachmentUrl }}</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="feedbackVisible = false">取消</el-button>
        <el-button v-if="activeTask?.status !== 'CLOSED'" type="primary" :loading="submitting" @click="submitFeedback">提交反馈</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, Bell, ChatLineRound, CircleCheck, Download, Iphone, Refresh, Search, Tickets, Upload, VideoPlay } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import { auth, can } from '../store'
import { downloadCsv } from '../utils/exportCsv'
import { severityMeta, statusMeta } from '../utils/labels'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const batchUrging = ref(false)
const tasks = ref([])
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref(null)
const detailOutbox = ref([])
const feedbackVisible = ref(false)
const submitting = ref(false)
const activeTask = ref(null)
const filters = reactive({
  keyword: String(route.query.keyword || ''),
  status: String(route.query.status || '')
})
const feedback = reactive({ result: 'NORMAL', problem: '', disposal: '', attachmentUrl: '', watermark: '' })
const uploadHeaders = computed(() => ({ 'X-Token': auth.token }))

const statusOptions = [
  { label: '待下发', value: 'PENDING_DISPATCH' },
  { label: '已下发', value: 'DISPATCHED' },
  { label: '执行中', value: 'IN_PROGRESS' },
  { label: '已反馈', value: 'FEEDBACK' },
  { label: '已关闭', value: 'CLOSED' }
]

const onlyOverdue = ref(false)

const quickStatusTabs = [
  { label: '全部', value: '' },
  { label: '待下发', value: 'PENDING_DISPATCH' },
  { label: '现场执行', value: 'DISPATCHED,IN_PROGRESS' },
  { label: '待审核反馈', value: 'FEEDBACK' },
  { label: '已关闭', value: 'CLOSED' }
]

const stats = computed(() => ({
  pending: tasks.value.filter((x) => x.status === 'PENDING_DISPATCH').length,
  open: tasks.value.filter((x) => ['DISPATCHED', 'IN_PROGRESS'].includes(x.status)).length,
  feedback: tasks.value.filter((x) => x.status === 'FEEDBACK').length,
  closed: tasks.value.filter((x) => x.status === 'CLOSED').length,
  overdue: tasks.value.filter((x) => x.slaStatus === 'OVERDUE').length
}))

const displayedTasks = computed(() =>
  onlyOverdue.value ? tasks.value.filter((x) => x.slaStatus === 'OVERDUE') : tasks.value
)

const flowSteps = computed(() => [
  { label: '待下发', filterValue: 'PENDING_DISPATCH', value: stats.value.pending, hint: '已研判，等待派单', icon: Tickets, tone: 'amber' },
  { label: '现场执行', filterValue: 'DISPATCHED,IN_PROGRESS', value: stats.value.open, hint: '已下发 / 现场取证', icon: VideoPlay, tone: 'blue' },
  { label: '待审核反馈', filterValue: 'FEEDBACK', value: stats.value.feedback, hint: '现场已回传，待关闭', icon: ChatLineRound, tone: 'green' },
  { label: '已闭环', filterValue: 'CLOSED', value: stats.value.closed, hint: '审核关闭并回写画像', icon: CircleCheck, tone: 'navy' }
])

function selectFlowStep(value) {
  onlyOverdue.value = false
  filters.status = filters.status === value ? '' : value
  load()
}

function selectStatusTab(value) {
  onlyOverdue.value = false
  filters.status = value
  load()
}

function toggleOverdue() {
  onlyOverdue.value = !onlyOverdue.value
  if (onlyOverdue.value && filters.status) {
    filters.status = ''
    load()
  }
}

const taskCount = computed(() => tasks.value.length)
const closureRate = computed(() => taskCount.value ? Math.round(stats.value.closed * 100 / taskCount.value) : 0)

const detailTimeline = computed(() => {
  const task = detail.value
  if (!task) return []
  return [
    { label: '任务创建', time: task.createdAt, done: true, hint: '线索确认后生成核查任务' },
    { label: '下发移动端', time: task.dispatchedAt, done: !!task.dispatchedAt, hint: '写入 outbox 并推送现场' },
    { label: '现场反馈', time: task.feedbackAt, done: !!task.feedbackAt, hint: '现场取证与处置结果回写' },
    { label: '审核关闭', time: task.closedAt, done: task.status === 'CLOSED', hint: '核对反馈后关闭并刷新画像' }
  ]
})

function isOverdue(dueAt) {
  if (!dueAt) return false
  const time = new Date(String(dueAt).replace(' ', 'T')).getTime()
  return Number.isFinite(time) && time < Date.now()
}

function aiStatusLabel(status) {
  return { DONE: '已研判', NONE: '未研判', PENDING: '研判中', FAILED: '研判失败', REFUSED: '无依据拒答' }[status] || status || '—'
}

function feedbackMeta(result) {
  return {
    ISSUE: { label: '发现问题', type: 'danger' },
    NORMAL: { label: '未发现问题', type: 'success' },
    '属实': { label: '发现问题', type: 'danger' },
    '部分属实': { label: '部分属实', type: 'warning' },
    '不属实': { label: '未发现问题', type: 'success' }
  }[result] || { label: result || '已反馈', type: 'info' }
}

function goEvent() {
  if (detail.value?.eventId) router.push(`/events/${detail.value.eventId}`)
}

function goEnterprise() {
  if (detail.value?.enterpriseId) router.push(`/enterprises/${detail.value.enterpriseId}`)
}

function goIntegration() {
  router.push('/integration')
}

async function openDetail(row) {
  if (!row?.id) return
  detailVisible.value = true
  detailLoading.value = true
  try {
    const [taskRes, outboxRes] = await Promise.all([
      api.get(`/inspection-tasks/${row.id}`),
      api.get('/integration/outbox', { params: { limit: 100 } })
    ])
    detail.value = taskRes.data
    detailOutbox.value = (outboxRes.data || []).filter((item) => String(item.taskId) === String(row.id))
  } finally {
    detailLoading.value = false
  }
}

async function refreshDetail() {
  if (!detailVisible.value || !detail.value?.id) return
  await openDetail(detail.value)
}

function openMobile() {
  router.push('/m/tasks')
}

async function batchUrgeOverdue() {
  batchUrging.value = true
  try {
    const { data } = await api.post('/inspection-tasks/batch-urge', {})
    ElMessage.success(`已向 ${data.urged || 0} 件超时在办任务发送督办提醒`)
    await load()
  } finally {
    batchUrging.value = false
  }
}

function exportTasks() {
  downloadCsv(
    `核查任务台账-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { label: '任务号', key: 'taskNo' },
      { label: '任务标题', key: 'title' },
      { label: '企业名称', key: 'enterpriseName' },
      { label: '状态', get: (r) => statusMeta(r.status).label },
      { label: '执行人', key: 'assignee' },
      { label: '截止时间', key: 'dueAt' },
      { label: 'SLA状态', key: 'slaStatus' },
      { label: '督办次数', key: 'urgeCount' },
      { label: '下发时间', key: 'dispatchedAt' },
      { label: '反馈时间', key: 'feedbackAt' },
      { label: '关闭时间', key: 'closedAt' }
    ],
    tasks.value
  )
}

function statusClass(status) {
  if (status === 'FEEDBACK') return 'green'
  if (status === 'PENDING_DISPATCH') return 'amber'
  if (status === 'CLOSED') return 'gray'
  return ''
}

async function load() {
  loading.value = true
  try {
    const statuses = String(filters.status || '').split(',').map((item) => item.trim()).filter(Boolean)
    const params = { keyword: filters.keyword }
    if (statuses.length === 1) params.status = statuses[0]
    const { data } = await api.get('/inspection-tasks', { params })
    tasks.value = statuses.length > 1 ? data.filter((item) => statuses.includes(item.status)) : data
  } finally {
    loading.value = false
  }
}

async function dispatchTask(row) {
  await api.post(`/inspection-tasks/${row.id}/dispatch`)
  ElMessage.success('任务已下发到移动端')
  await load()
  await refreshDetail()
}

async function urgeTask(row) {
  await api.post(`/inspection-tasks/${row.id}/urge`)
  ElMessage.success('督办已发送')
  await load()
  await refreshDetail()
}

async function openFeedback(row) {
  const { data } = await api.get(`/inspection-tasks/${row.id}`)
  activeTask.value = data
  const existing = data.feedback || {}
  feedback.result = existing.result || 'NORMAL'
  feedback.problem = existing.problem || ''
  feedback.disposal = existing.disposal || ''
  feedback.attachmentUrl = existing.attachmentUrl || ''
  feedbackVisible.value = true
}

function onUploadSuccess(response) {
  feedback.attachmentUrl = response.url
  ElMessage.success('附件上传成功')
}

function onUploadError() {
  ElMessage.error('附件上传失败')
}

async function submitFeedback() {
  if (!activeTask.value) return
  submitting.value = true
  try {
    const now = new Date()
    feedback.watermark = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} · 北京市海淀区（模拟定位）`
    await api.post(`/inspection-tasks/${activeTask.value.id}/feedback`, feedback)
    ElMessage.success('反馈已提交')
    feedbackVisible.value = false
    await load()
    await refreshDetail()
  } finally {
    submitting.value = false
  }
}

async function closeTask(row) {
  await ElMessageBox.confirm('确认关闭该核查任务？关闭后企业画像与闭环统计会同步更新。', '关闭任务', { type: 'warning' })
  await api.post(`/inspection-tasks/${row.id}/close`)
  ElMessage.success('任务已关闭')
  await load()
  await refreshDetail()
}

let keywordTimer = null
watch(() => filters.keyword, () => {
  if (keywordTimer) clearTimeout(keywordTimer)
  keywordTimer = setTimeout(load, 220)
})

onMounted(async () => {
  await load()
  const taskNo = String(route.query.taskNo || '')
  if (!taskNo) return
  const found = tasks.value.find((item) => item.taskNo === taskNo)
  if (found) openDetail(found)
  else ElMessage.info('当前筛选条件下没有找到该任务')
})
</script>

<style scoped>
.toolbar-card { margin-bottom: 14px; padding: 12px 16px; }
.toolbar-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.toolbar-right { display: flex; align-items: center; gap: 8px; }

.task-cell { display: flex; align-items: center; gap: 10px; }
.task-icon { width: 34px; height: 34px; border-radius: 8px; background: #eff6ff; color: #1d4ed8; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.task-icon.green { background: #ecfdf5; color: #059669; }
.task-icon.amber { background: #fffbeb; color: #b45309; }
.task-icon.gray { background: #f1f5f9; color: #64748b; }
.task-title { font-size: 13.5px; font-weight: 650; color: var(--ink); }
.task-sub { margin-top: 3px; font-size: 12px; color: var(--muted); }
.due { font-size: 12.5px; color: var(--ink-2); display: flex; flex-direction: column; gap: 2px; font-variant-numeric: tabular-nums; }
.due.overdue { color: #dc2626; font-weight: 600; }
.due span { font-size: 12px; color: #dc2626; }
.urge { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.feedback-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; margin-bottom: 16px; padding: 12px; background: #f8fafc; border: 1px solid var(--line); border-radius: 10px; }
.feedback-title { font-size: 14px; font-weight: 650; }
.feedback-sub { margin-top: 4px; font-size: 12px; color: var(--muted); }
.uploaded { margin-top: 6px; font-size: 12px; color: var(--teal); word-break: break-all; }

.task-flow { margin-bottom: 14px; }
.flow-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.flow-step {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid var(--line);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.flow-step:hover { border-color: #cbd5e1; background: #f8fafc; }
.flow-step.active { border-color: var(--teal); background: var(--teal-soft); }
.flow-no { color: #cbd5e1; font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; font-weight: 600; position: absolute; right: 14px; top: 12px; }
.flow-icon { width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
.flow-step.tone-amber .flow-icon { background: #fffbeb; color: #b45309; }
.flow-step.tone-blue .flow-icon { background: #eff6ff; color: #1d4ed8; }
.flow-step.tone-green .flow-icon { background: #ecfdf5; color: #059669; }
.flow-step.tone-navy .flow-icon { background: #f1f5f9; color: #334155; }
.flow-copy { min-width: 0; }
.flow-copy span { display: block; color: var(--muted); font-size: 12.5px; font-weight: 500; }
.flow-copy b { display: block; margin-top: 3px; color: var(--ink); font-size: 22px; line-height: 1.1; font-variant-numeric: tabular-nums; }
.flow-copy b small { margin-left: 3px; font-size: 12px; color: var(--muted); font-weight: 400; }
.flow-copy em { display: block; margin-top: 4px; color: var(--muted); font-size: 12px; font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.closure-strip {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.closure-strip-left { flex: 1; min-width: 240px; }
.closure-strip-title { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.closure-strip-title b { font-size: 14.5px; color: var(--ink); font-variant-numeric: tabular-nums; }
.closure-strip-title span { font-size: 12.5px; color: var(--muted); }
.closure-strip-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.apk-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #ffffff;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.apk-btn:hover { background: #f8fafc; border-color: #cbd5e1; color: var(--ink); }

@media (max-width: 960px) {
  .flow-steps { grid-template-columns: 1fr 1fr; }
}

:deep(.el-table__row) { cursor: pointer; }
.task-detail { padding: 4px 4px 26px; }
.detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 15px; border-bottom: 1px solid var(--line); }
.detail-kicker { color: var(--muted); font-family: "JetBrains Mono", Consolas, monospace; font-size: 11px; letter-spacing: 0.06em; }
.detail-head h2 { margin: 6px 0 0; color: var(--ink); font-size: 19px; line-height: 1.4; }
.detail-head p { margin: 5px 0 0; color: var(--muted); font-size: 13px; }
.detail-stat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.detail-stat-grid > div { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: #f8fafc; }
.detail-stat-grid span { display: block; color: var(--muted); font-size: 12px; }
.detail-stat-grid b { display: block; margin-top: 5px; color: var(--ink); font-size: 13.5px; word-break: break-all; }
.detail-stat-grid b.overdue { color: #dc2626; }
.detail-stat-grid em { display: block; margin-top: 4px; color: var(--muted); font-size: 12px; font-style: normal; }
.detail-section { margin-top: 20px; }
.detail-section h3 { margin: 0 0 10px; color: var(--ink); font-size: 14.5px; font-weight: 650; }
.section-title-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.section-title-row h3 { margin: 0; }
.task-timeline { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.timeline-item { display: flex; gap: 8px; padding: 10px; border: 1px dashed var(--line); border-radius: 10px; background: #f8fafc; }
.timeline-item.done { border-style: solid; border-color: #99f6e4; background: #f0fdfa; }
.timeline-dot { width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: #e2e8f0; color: #64748b; font-size: 11px; font-weight: 700; }
.timeline-item.done .timeline-dot { background: var(--teal); color: #ffffff; }
.timeline-item b { display: block; color: var(--ink); font-size: 12.5px; }
.timeline-item em { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; font-style: normal; line-height: 1.5; }
.clue-card { border: 1px solid var(--line); border-radius: 10px; background: #f8fafc; padding: 12px 14px; }
.clue-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.clue-top b { display: block; color: var(--ink); font-size: 13.5px; }
.clue-top span { display: block; margin-top: 4px; color: var(--muted); font-size: 12px; }
.clue-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
.clue-grid > div { padding: 8px 10px; border-radius: 8px; background: #ffffff; border: 1px solid var(--line-soft); }
.clue-grid > div.wide { grid-column: span 2; }
.clue-grid span { display: block; color: var(--muted); font-size: 12px; }
.clue-grid b { display: block; margin-top: 3px; color: var(--ink); font-size: 13px; }
.feedback-card { padding: 14px; border: 1px solid #ccfbf1; border-radius: 10px; background: #f0fdfa; }
.feedback-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.feedback-top span { color: var(--muted); font-size: 12px; }
.feedback-row { display: flex; gap: 10px; margin-top: 10px; font-size: 13px; }
.feedback-row span { flex: 0 0 64px; color: var(--muted); }
.feedback-row p { margin: 0; color: var(--ink-2); line-height: 1.65; }
.feedback-watermark { margin-top: 10px; padding-top: 8px; border-top: 1px dashed #99f6e4; color: var(--muted); font-size: 12px; }
.attachment-link { display: inline-block; margin-top: 10px; color: var(--teal); font-size: 13px; font-weight: 600; }
.detail-empty { padding: 18px; border: 1px dashed var(--line); border-radius: 10px; color: var(--muted); font-size: 13px; text-align: center; background: #f8fafc; }
.outbox-list { display: flex; flex-direction: column; gap: 8px; }
.outbox-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: #ffffff; }
.outbox-row b { display: block; color: var(--ink); font-size: 13px; }
.outbox-row em { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; font-style: normal; }
.outbox-side { display: flex; align-items: center; gap: 8px; }
.outbox-side small { color: var(--muted); font-size: 12px; }
.detail-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--line); }
@media (max-width: 720px) {
  .detail-stat-grid, .clue-grid, .task-timeline { grid-template-columns: 1fr 1fr; }
}
</style>
