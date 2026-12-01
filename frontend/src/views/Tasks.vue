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
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="guide-bar">
      <div class="guide-main">
        <span class="guide-kicker">下一步建议</span>
        <b>{{ taskGuide.title }}</b>
        <p>{{ taskGuide.desc }}</p>
      </div>
      <div class="guide-actions">
        <el-button type="primary" @click="applyTaskGuide">{{ taskGuide.action }}</el-button>
        <span class="guide-note">闭环率 {{ closureRate }}% · 超时 {{ stats.overdue }} 件</span>
      </div>
    </div>

    <div class="task-flow">
      <div class="flow-head">
        <div>
          <span class="flow-kicker">FIELD CLOSURE</span>
          <b>核查任务闭环链路</b>
        </div>
        <span class="flow-note">下发 → 接收 → 现场取证 → 反馈 → 审核关闭</span>
      </div>
      <div class="flow-steps">
        <div v-for="(step, index) in flowSteps" :key="step.label" class="flow-step" :class="`tone-${step.tone}`">
          <span class="flow-no">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="flow-icon"><el-icon><component :is="step.icon" /></el-icon></span>
          <div class="flow-copy">
            <span>{{ step.label }}<HelpTip v-if="step.tip" :text="step.tip" /></span>
            <b>{{ step.value }}<small>件</small></b>
            <em>{{ step.hint }}</em>
          </div>
        </div>
      </div>
    </div>

    <div class="card card-pad" style="margin-bottom:18px">
      <div class="filter-bar" style="margin-bottom:0">
        <el-input v-model="filters.keyword" placeholder="搜索任务号 / 企业 / 标题" clearable :prefix-icon="Search" @keyup.enter="load" />
        <el-select v-model="filters.status" placeholder="全部状态" clearable>
          <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value" />
        </el-select>
        <el-button type="primary" @click="load">查询</el-button>
        <div class="grow"></div>
        <span class="tiny muted">移动端任务由现场核查人员接收</span>
      </div>
    </div>

    <div class="card">
      <el-table :data="tasks" v-loading="loading" style="width:100%" @row-click="openDetail">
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
      <div v-if="!loading && !tasks.length" class="empty-block"><el-icon><Tickets /></el-icon><span>暂无核查任务</span></div>
    </div>

    <div class="task-secondary">
      <section class="card card-pad mobile-bridge-card">
        <div class="bridge-copy">
          <span class="bridge-kicker">FIELD EXECUTION</span>
          <h3>现场执行端</h3>
          <p>现场核查人员可通过移动 H5 或 Android 现场端接收任务、拍摄带时间地点水印的照片，并将处置结果回写闭环。</p>
          <div class="bridge-stats">
            <div><b>{{ stats.open }}</b><span>现场执行</span></div>
            <div><b>{{ stats.feedback }}</b><span>待审核</span></div>
            <div><b :class="{ danger: stats.overdue }">{{ stats.overdue }}</b><span>超时</span></div>
          </div>
          <div class="bridge-actions">
            <el-button v-if="can('mobile:task')" type="primary" @click="openMobile"><el-icon><Iphone /></el-icon> 打开移动 H5</el-button>
            <a class="apk-link" href="/downloads/fixed-source-mobile-debug.apk" target="_blank">下载 Android APK</a>
          </div>
        </div>
        <div class="phone-mock">
          <div class="phone-screen">
            <span class="phone-notch"></span>
            <div class="phone-brand">净源智研 <span>现场核查</span></div>
            <div v-for="task in tasks.slice(0, 2)" :key="task.id" class="phone-task">
              <b>{{ task.title }}</b>
              <span>{{ task.enterpriseName }}</span>
              <em>{{ statusMeta(task.status).label }} · {{ task.taskNo }}</em>
            </div>
            <div v-if="!tasks.length" class="phone-empty">暂无任务</div>
          </div>
        </div>
      </section>

      <section class="card card-pad closure-overview">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 任务闭环质量</h3>
          <span class="soft-pill green">{{ stats.closed }} 件已关闭</span>
        </div>
        <div class="closure-main">
          <div class="closure-ring" :style="closureRingStyle">
            <div>
              <strong>{{ closureRate }}<small>%</small></strong>
              <span>闭环率 <HelpTip text="已关闭任务 / 全部任务；超时任务应优先督办，现场反馈后及时审核关闭。" /></span>
            </div>
          </div>
          <div class="closure-stats">
            <div v-for="step in flowSteps" :key="step.label">
              <span>{{ step.label }}</span>
              <b>{{ step.value }}</b>
              <i><em :style="{ width: `${taskCount ? Math.round(step.value * 100 / taskCount) : 0}%` }"></em></i>
            </div>
          </div>
        </div>
        <p class="closure-note">闭环率按“已关闭任务 / 全部任务”计算；超时任务应优先督办，现场反馈后需及时审核关闭。</p>
      </section>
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
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, ChatLineRound, CircleCheck, Iphone, Refresh, Search, Tickets, Upload, VideoPlay } from '@element-plus/icons-vue'
import api from '../api'
import HelpTip from '../components/HelpTip.vue'
import { auth, can } from '../store'
import { severityMeta, statusMeta } from '../utils/labels'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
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

const stats = computed(() => ({
  pending: tasks.value.filter((x) => x.status === 'PENDING_DISPATCH').length,
  open: tasks.value.filter((x) => ['DISPATCHED', 'IN_PROGRESS'].includes(x.status)).length,
  feedback: tasks.value.filter((x) => x.status === 'FEEDBACK').length,
  closed: tasks.value.filter((x) => x.status === 'CLOSED').length,
  overdue: tasks.value.filter((x) => x.slaStatus === 'OVERDUE').length
}))

const flowSteps = computed(() => [
  { label: '待下发', value: stats.value.pending, hint: '已完成研判，等待派单', icon: Tickets, tone: 'amber', tip: '已研判确认、尚未推送移动端；下发后进入现场执行。' },
  { label: '现场执行', value: stats.value.open, hint: '已下发 / 现场接收', icon: VideoPlay, tone: 'blue' },
  { label: '待审核反馈', value: stats.value.feedback, hint: '现场已回传，等待关闭', icon: ChatLineRound, tone: 'green', tip: '现场已回传、等待审核关闭；超过 SLA 未回传的计入待回执。' },
  { label: '已闭环', value: stats.value.closed, hint: '审核关闭并回写画像', icon: CircleCheck, tone: 'navy' }
])

const taskCount = computed(() => tasks.value.length)
const closureRate = computed(() => taskCount.value ? Math.round(stats.value.closed * 100 / taskCount.value) : 0)

const taskGuide = computed(() => {
  if (stats.value.overdue) {
    return {
      title: `先督办 ${stats.value.overdue} 件已超时任务`,
      desc: '超时任务优先于普通待办；进入执行中列表后可逐条督办，必要时联系现场人员确认进度。',
      action: '查看执行中任务'
    }
  }
  if (stats.value.pending) {
    return {
      title: `有 ${stats.value.pending} 件任务等待下发`,
      desc: '这些任务已完成研判但尚未推送现场，建议先完成下发，避免现场核查滞后。',
      action: '筛选待下发'
    }
  }
  if (stats.value.feedback) {
    return {
      title: `有 ${stats.value.feedback} 件现场反馈等待审核`,
      desc: '核对现场照片、处置结果与回执信息，确认无误后关闭任务并回写企业画像。',
      action: '筛选待审核'
    }
  }
  if (stats.value.open) {
    return {
      title: `${stats.value.open} 件任务正在现场执行`,
      desc: '如需了解进度，可按任务号搜索或打开任务详情查看时间线与移动端回执。',
      action: '查看执行中任务'
    }
  }
  return {
    title: '当前没有需要推进的任务',
    desc: '可以查看已闭环任务的处置记录，或从事件工作台继续研判新的异常事件。',
    action: '查看全部任务'
  }
})

function applyTaskGuide() {
  if (stats.value.overdue) {
    filters.status = 'IN_PROGRESS'
  } else if (stats.value.pending) {
    filters.status = 'PENDING_DISPATCH'
  } else if (stats.value.feedback) {
    filters.status = 'FEEDBACK'
  } else if (stats.value.open) {
    filters.status = 'IN_PROGRESS'
  } else {
    filters.status = ''
  }
  load()
}
const closureRingStyle = computed(() => ({
  background: `conic-gradient(#22a98e ${closureRate.value}%, #eaf2f4 ${closureRate.value}% 100%)`
}))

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
  window.open('/m/tasks', '_blank')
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
.task-cell { display: flex; align-items: center; gap: 11px; }
.task-icon { width: 36px; height: 36px; border-radius: 9px; background: #eaf1f7; color: #3b73a6; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.task-icon.green { background: #e8f3f1; color: #28795d; }
.task-icon.amber { background: #faf1df; color: #8d5a0b; }
.task-icon.gray { background: #f0f4f4; color: #73878e; }
.task-title { font-size: 12px; font-weight: 700; color: var(--ink); }
.task-sub { margin-top: 4px; font-size: 10px; color: var(--muted); }
.due { font-size: 11px; color: var(--ink-2); display: flex; flex-direction: column; gap: 2px; }
.due.overdue { color: #a73832; font-weight: 650; }
.due span { font-size: 9px; color: #a73832; }
.urge { font-size: 12px; color: var(--muted); }
.feedback-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; margin-bottom: 16px; padding: 12px; background: #f7f9f9; border: 1px solid var(--line); border-radius: 9px; }
.feedback-title { font-size: 13px; font-weight: 700; }
.feedback-sub { margin-top: 4px; font-size: 10px; color: var(--muted); }
.uploaded { margin-top: 5px; font-size: 10px; color: var(--teal-dark); word-break: break-all; }

.task-flow {
  position: relative;
  margin-bottom: 16px;
  padding: 15px 17px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: #fff;
  box-shadow: var(--shadow);
}
.flow-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.flow-kicker { display: block; color: #96a9b5; font-family: "Cascadia Code", Consolas, monospace; font-size: 7px; letter-spacing: 1.3px; }
.flow-head b { display: block; margin-top: 3px; color: var(--ink); font-size: 13px; }
.flow-note { color: #8fa4af; font-size: 9px; }
.flow-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.flow-step {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 64px;
  padding: 10px 11px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #edf3f6;
}
.flow-step + .flow-step::before {
  content: "";
  position: absolute;
  left: -9px;
  top: 50%;
  width: 8px;
  height: 1px;
  background: #cddfe5;
}
.flow-step + .flow-step::after {
  content: "";
  position: absolute;
  left: -6px;
  top: calc(50% - 2px);
  width: 4px;
  height: 4px;
  border-right: 1px solid #9eb8c2;
  border-top: 1px solid #9eb8c2;
  transform: rotate(45deg);
}
.flow-no { color: #b4c2cb; font-family: "Cascadia Code", Consolas, monospace; font-size: 7px; position: absolute; right: 8px; top: 7px; }
.flow-icon { width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 13px; flex-shrink: 0; }
.flow-step.tone-amber .flow-icon { background: #a96c12; }
.flow-step.tone-blue .flow-icon { background: #3b73a6; }
.flow-step.tone-green .flow-icon { background: #28795d; }
.flow-step.tone-navy .flow-icon { background: #304a53; }
.flow-copy { min-width: 0; }
.flow-copy span { display: block; color: #8298a5; font-size: 8px; }
.flow-copy b { display: block; margin-top: 1px; color: var(--ink); font-size: 17px; line-height: 1.1; }
.flow-copy b small { margin-left: 1px; font-size: 8px; color: #94a7b2; font-weight: 400; }
.flow-copy em { display: block; margin-top: 3px; color: #a0b0b9; font-size: 7.5px; font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 900px) {
  .flow-steps { grid-template-columns: 1fr 1fr; }
  .flow-step + .flow-step::before, .flow-step + .flow-step::after { display: none; }
}

.task-secondary {
  display: grid;
  grid-template-columns: 1.28fr 0.72fr;
  gap: 16px;
  margin-top: 16px;
}
.mobile-bridge-card { display: flex; gap: 22px; align-items: center; overflow: hidden; }
.bridge-copy { flex: 1; min-width: 0; }
.bridge-kicker { display: block; color: #96a9b5; font-family: "Cascadia Code", Consolas, monospace; font-size: 7px; letter-spacing: 1.4px; }
.bridge-copy h3 { margin: 5px 0 7px; color: var(--ink); font-size: 18px; }
.bridge-copy p { margin: 0; max-width: 510px; color: #7f95a2; font-size: 10px; line-height: 1.8; }
.bridge-stats { display: flex; gap: 22px; margin-top: 14px; }
.bridge-stats div { display: flex; flex-direction: column; gap: 2px; }
.bridge-stats b { color: var(--ink); font-size: 20px; line-height: 1; }
.bridge-stats b.danger { color: var(--red); }
.bridge-stats span { color: #94a7b2; font-size: 8px; }
.bridge-actions { display: flex; align-items: center; gap: 12px; margin-top: 15px; flex-wrap: wrap; }
.apk-link { color: var(--teal-dark); font-size: 10px; font-weight: 600; }
.apk-link:hover { text-decoration: underline; }
.phone-mock {
  width: 176px;
  height: 236px;
  padding: 8px;
  border-radius: 24px;
  background: linear-gradient(160deg, #102d3f, #071a28);
  box-shadow: 0 16px 30px rgba(11, 32, 47, 0.2);
  transform: rotate(2deg);
  flex-shrink: 0;
}
.phone-screen {
  position: relative;
  height: 100%;
  border-radius: 18px;
  background: linear-gradient(180deg, #edf8f6, #f8fbfc 40%);
  padding: 27px 10px 10px;
  overflow: hidden;
}
.phone-notch {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  width: 50px;
  height: 5px;
  border-radius: 5px;
  background: #17384d;
  opacity: 0.7;
}
.phone-brand { display: flex; align-items: center; justify-content: space-between; color: #17384d; font-size: 8px; font-weight: 700; padding: 0 2px 8px; }
.phone-brand span { color: #2b9b88; font-size: 7px; font-weight: 500; }
.phone-task { margin-bottom: 6px; padding: 7px; border-radius: 8px; background: #fff; border: 1px solid #e4f0f0; box-shadow: 0 3px 8px rgba(15, 33, 55, 0.04); }
.phone-task b { display: block; color: #28495e; font-size: 7px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.phone-task span { display: block; margin-top: 2px; color: #8ba0ad; font-size: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.phone-task em { display: block; margin-top: 3px; color: #168f7d; font-size: 6px; font-style: normal; }
.phone-empty { padding: 22px 0; text-align: center; color: #9bafb9; font-size: 8px; }
.closure-overview { min-width: 0; }
.closure-main { display: flex; align-items: center; gap: 20px; padding: 4px 0 2px; }
.closure-ring {
  width: 112px;
  height: 112px;
  border-radius: 50%;
  padding: 9px;
  flex-shrink: 0;
  box-shadow: 0 0 0 1px rgba(226, 237, 242, 0.9), 0 10px 22px rgba(15, 33, 55, 0.07);
}
.closure-ring > div { width: 100%; height: 100%; border-radius: 50%; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.closure-ring strong { color: var(--ink); font-size: 25px; line-height: 1; }
.closure-ring strong small { color: #8097a4; font-size: 8px; }
.closure-ring span { margin-top: 4px; color: #94a7b2; font-size: 8px; }
.closure-stats { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.closure-stats > div { display: grid; grid-template-columns: 64px 20px 1fr; align-items: center; gap: 6px; }
.closure-stats span { color: #8298a5; font-size: 8px; }
.closure-stats b { color: var(--ink-2); font-size: 10px; text-align: right; }
.closure-stats i { display: block; height: 4px; border-radius: 3px; background: #eef4f6; overflow: hidden; }
.closure-stats em { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #9ce0d5, #168f7d); }
.closure-note { margin: 12px 0 0; padding-top: 10px; border-top: 1px dashed #edf3f6; color: #9aadb7; font-size: 8px; line-height: 1.65; }
@media (max-width: 1100px) {
  .task-secondary { grid-template-columns: 1fr; }
}
@media (max-width: 700px) {
  .mobile-bridge-card { align-items: flex-start; flex-direction: column; }
  .phone-mock { display: none; }
}

:deep(.el-table__row) { cursor: pointer; }
.task-detail { padding: 4px 4px 26px; }
.detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 15px; border-bottom: 1px solid var(--line); }
.detail-kicker { color: #96a9b5; font-family: "Cascadia Code", Consolas, monospace; font-size: 8px; letter-spacing: 1.4px; }
.detail-head h2 { margin: 6px 0 0; color: var(--ink); font-size: 18px; line-height: 1.4; }
.detail-head p { margin: 5px 0 0; color: var(--muted); font-size: 11px; }
.detail-stat-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
.detail-stat-grid > div { padding: 10px 11px; border: 1px solid #edf3f6; border-radius: 10px; background: #f9fcfe; }
.detail-stat-grid span { display: block; color: var(--muted-2); font-size: 9px; }
.detail-stat-grid b { display: block; margin-top: 5px; color: var(--ink); font-size: 13px; word-break: break-all; }
.detail-stat-grid b.overdue { color: #b2413a; }
.detail-stat-grid em { display: block; margin-top: 3px; color: var(--muted-2); font-size: 8px; font-style: normal; }
.detail-section { margin-top: 20px; }
.detail-section h3 { margin: 0 0 10px; color: var(--ink); font-size: 12px; }
.section-title-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.section-title-row h3 { margin: 0; }
.task-timeline { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.timeline-item { position: relative; display: flex; gap: 8px; padding: 10px; border: 1px dashed #e3ebf1; border-radius: 10px; background: #fbfdfe; }
.timeline-item.done { border-style: solid; border-color: #cfe9e3; background: #f6fcf9; }
.timeline-dot { width: 20px; height: 20px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; background: #eef3f7; color: #8a99ad; font-size: 9px; font-weight: 700; }
.timeline-item.done .timeline-dot { background: #168779; color: #fff; }
.timeline-item b { display: block; color: var(--ink-2); font-size: 10px; }
.timeline-item em { display: block; margin-top: 3px; color: var(--muted-2); font-size: 8px; font-style: normal; line-height: 1.5; }
.clue-card { border: 1px solid #edf3f6; border-radius: 11px; background: #fbfdfe; padding: 12px; }
.clue-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.clue-top b { display: block; color: var(--ink); font-size: 12px; }
.clue-top span { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; }
.clue-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
.clue-grid > div { padding: 7px 9px; border-radius: 8px; background: #f3f8fb; }
.clue-grid > div.wide { grid-column: span 2; }
.clue-grid span { display: block; color: var(--muted-2); font-size: 8px; }
.clue-grid b { display: block; margin-top: 3px; color: var(--ink-2); font-size: 10px; }
.feedback-card { padding: 12px; border: 1px solid #e5f0ed; border-radius: 11px; background: #f7fcfa; }
.feedback-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.feedback-top span { color: var(--muted); font-size: 9px; }
.feedback-row { display: flex; gap: 10px; margin-top: 9px; font-size: 10px; }
.feedback-row span { flex: 0 0 56px; color: var(--muted-2); }
.feedback-row p { margin: 0; color: var(--ink-2); line-height: 1.65; }
.feedback-watermark { margin-top: 9px; padding-top: 8px; border-top: 1px dashed #dbeae5; color: var(--muted); font-size: 9px; }
.attachment-link { display: inline-block; margin-top: 9px; color: var(--teal-dark); font-size: 10px; font-weight: 600; }
.detail-empty { padding: 16px; border: 1px dashed #e3ebf1; border-radius: 10px; color: var(--muted-2); font-size: 10px; text-align: center; background: #fbfdfe; }
.outbox-list { display: flex; flex-direction: column; gap: 7px; }
.outbox-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 11px; border: 1px solid #edf3f6; border-radius: 9px; background: #fbfdfe; }
.outbox-row b { display: block; color: var(--ink-2); font-size: 10px; }
.outbox-row em { display: block; margin-top: 3px; color: var(--muted); font-size: 8px; font-style: normal; }
.outbox-side { display: flex; align-items: center; gap: 8px; }
.outbox-side small { color: var(--muted-2); font-size: 8px; }
.detail-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--line); }
@media (max-width: 720px) {
  .detail-stat-grid, .clue-grid { grid-template-columns: 1fr 1fr; }
  .task-timeline { grid-template-columns: 1fr 1fr; }
}
</style>
