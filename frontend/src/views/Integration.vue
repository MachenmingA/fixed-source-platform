<template>
  <div class="page" v-loading="loading">
    <div class="page-head">
      <div>
        <h1 class="page-title">集成对账</h1>
        <p class="page-sub">任务下发消息、回执、重试与每日对账记录</p>
      </div>
      <div class="page-actions">
        <el-button v-if="can('integration:manage')" type="primary" :loading="reconciling" @click="reconcile"><el-icon><Connection /></el-icon> 执行对账</el-button>
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
      </div>
    </div>

    <div class="stat-grid">
      <div class="stat-card"><div class="stat-label">下发消息<HelpTip text="写入 outbox 下发队列的记录：任务先落库再推送移动端，失败可重试、过程可追溯。" /></div><div class="stat-value">{{ summary.messages || 0 }}<small>条</small></div><div class="stat-hint">outbox 记录</div></div>
      <div class="stat-card"><div class="stat-label">已发送</div><div class="stat-value" style="color:#16a34a">{{ summary.sent || 0 }}<small>条</small></div><div class="stat-hint">状态 SENT</div></div>
      <div class="stat-card"><div class="stat-label">失败</div><div class="stat-value" style="color:#dc2626">{{ summary.failed || 0 }}<small>条</small></div><div class="stat-hint">可人工重发</div></div>
      <div class="stat-card"><div class="stat-label">已重试<HelpTip text="重试次数大于 0 的消息数，说明至少经历过一次推送失败后的重发。" /></div><div class="stat-value" style="color:#d97706">{{ summary.retried || 0 }}<small>条</small></div><div class="stat-hint">retry_count &gt; 0</div></div>
      <div class="stat-card"><div class="stat-label">进行中任务</div><div class="stat-value">{{ summary.openTasks || 0 }}<small>件</small></div><div class="stat-hint">未关闭</div></div>
      <div class="stat-card"><div class="stat-label">超时任务<HelpTip text="按任务截止时间与 SLA 时限判定已超期但未关闭的任务，会进入督办列表。" /></div><div class="stat-value" style="color:#dc2626">{{ summary.overdueTasks || 0 }}<small>件</small></div><div class="stat-hint">按 SLA 判定</div></div>
    </div>

    <div v-if="reconcileResult" class="card card-pad reconcile-card" style="margin-top:18px">
      <div class="card-head"><h3 class="card-title"><span class="dot"></span> 最近一次对账结果</h3><span class="soft-pill green">{{ reconcileResult.checkedAt }}</span></div>
      <div class="reconcile-grid">
        <div><span>进行中任务</span><b>{{ reconcileResult.openTasks }}</b></div>
        <div><span>超时任务</span><b class="red">{{ reconcileResult.overdueTasks }}</b></div>
        <div><span>已下发待回执<HelpTip text="任务已写入 outbox 并推送，但移动端超过 1 小时未接收或未反馈。" /></span><b class="amber">{{ reconcileResult.waitingReceipt }}</b></div>
        <div><span>失败消息</span><b class="red">{{ reconcileResult.failedOutbox }}</b></div>
        <div><span>待关闭反馈</span><b>{{ reconcileResult.feedbackTasks }}</b></div>
        <div><span>对账差异<HelpTip text="对账发现的不一致条数（任务无 SENT 消息、回执缺失等）；差异不等于失败，需人工核实后重发或关闭。" /></span><b :class="reconcileResult.diff ? 'red' : 'green'">{{ reconcileResult.diff }}</b></div>
      </div>
      <div class="reconcile-note">对账会检查已下发未回执、超时任务和 outbox 差异；差异不等于失败，需要人工核实后重发或关闭。</div>
    </div>

    <div class="card card-pad" style="margin-top:18px">
      <div class="card-head"><h3 class="card-title"><span class="dot"></span> 下发消息（outbox）</h3><span class="soft-pill">{{ outbox.length }} 条</span></div>
      <el-table :data="outbox" style="width:100%" @row-click="openMessage">
        <el-table-column label="消息" min-width="190">
          <template #default="{ row }"><span class="mono">{{ row.messageNo }}</span><div class="sub">{{ row.createdAt }}</div></template>
        </el-table-column>
        <el-table-column label="任务" min-width="180">
          <template #default="{ row }"><b class="strong">{{ row.taskNo }}</b><div class="sub">{{ row.title || '—' }}</div></template>
        </el-table-column>
        <el-table-column label="目标" width="100" prop="target" />
        <el-table-column label="状态" width="90">
          <template #header>状态<HelpTip text="SENT 推送成功，FAILED 推送失败可重发，PENDING 等待投递。" /></template>
          <template #default="{ row }"><el-tag size="small" :type="row.status === 'SENT' ? 'success' : row.status === 'FAILED' ? 'danger' : 'warning'">{{ row.status }}</el-tag></template>
        </el-table-column>
        <el-table-column label="重试" width="70" align="center" prop="retryCount">
          <template #header>重试<HelpTip text="该消息累计重发次数；多次失败仍不成功需检查移动端地址与网络。" /></template>
        </el-table-column>
        <el-table-column label="更新时间" width="160" prop="updatedAt" />
        <el-table-column label="操作" width="132" align="right">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click.stop="openMessage(row)">详情</el-button>
            <el-button v-if="can('integration:manage')" size="small" :disabled="row.status === 'SENT' && row.retryCount > 0" @click.stop="retry(row)">重发</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="!outbox.length" class="empty-block">
        <el-icon><Connection /></el-icon>
        <span>暂无下发消息，去任务中心下发任务后这里会出现 outbox 记录</span>
        <router-link class="empty-link" to="/tasks">去任务中心 <el-icon><ArrowRight /></el-icon></router-link>
      </div>
    </div>

    <el-dialog v-model="messageVisible" title="下发消息详情" width="700px" top="6vh" append-to-body destroy-on-close>
      <div v-if="activeMessage" class="message-detail">
        <div class="message-head">
          <div>
            <div class="message-no">{{ activeMessage.messageNo }}</div>
            <p>{{ activeMessage.title || '未关联任务标题' }} · {{ activeMessage.enterpriseName || '—' }}</p>
          </div>
          <el-tag :type="activeMessage.status === 'SENT' ? 'success' : activeMessage.status === 'FAILED' ? 'danger' : 'warning'" effect="plain">
            {{ activeMessage.status }}
          </el-tag>
        </div>

        <div class="message-grid">
          <div><span>任务号</span><b class="mono">{{ activeMessage.taskNo }}</b></div>
          <div><span>目标端</span><b>{{ activeMessage.target }}</b></div>
          <div><span>重试次数</span><b>{{ activeMessage.retryCount || 0 }}</b></div>
          <div><span>任务状态</span><b>{{ activeMessage.taskStatus || '—' }}</b></div>
          <div><span>创建时间</span><b>{{ activeMessage.createdAt }}</b></div>
          <div><span>更新时间</span><b>{{ activeMessage.updatedAt }}</b></div>
        </div>

        <div class="json-block">
          <div class="json-title">请求报文 <small>request_json</small></div>
          <pre>{{ prettyRequest }}</pre>
        </div>
        <div class="json-block">
          <div class="json-title">回执报文 <small>response_json</small></div>
          <pre>{{ prettyResponse }}</pre>
        </div>

        <div class="message-note">
          原型中的推送与回执为本地模拟；重发会更新状态与重试次数，并写入审计日志。
        </div>
      </div>
      <template #footer>
        <el-button @click="goTask">查看关联任务</el-button>
        <el-button v-if="can('integration:manage') && activeMessage?.status !== 'SENT'" type="primary" :loading="retrying" @click="retryActive">重新发送</el-button>
        <el-button @click="messageVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <div class="grid-2 integration-insights">
      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 任务下发与回执链路</h3>
          <span class="soft-pill green">outbox + receipt</span>
        </div>
        <div class="process-strip">
          <div class="process-step">
            <span class="process-index">01</span>
            <b>线索确认</b>
            <span>审核人员确认线索，生成可下发任务</span>
          </div>
          <div class="process-step">
            <span class="process-index">02</span>
            <b>任务生成</b>
            <span>任务号、执行人、SLA 截止时间固化</span>
          </div>
          <div class="process-step">
            <span class="process-index">03</span>
            <b>Outbox 下发</b>
            <span>写入消息、外部单号、目标移动端</span>
          </div>
          <div class="process-step">
            <span class="process-index">04</span>
            <b>现场回执</b>
            <span>移动端接收、取证、反馈并回写任务</span>
          </div>
          <div class="process-step">
            <span class="process-index">05</span>
            <b>审核关闭</b>
            <span>核对反馈后关闭任务，刷新画像</span>
          </div>
        </div>
        <div class="integration-note">
          <el-icon><InfoFilled /></el-icon>
          <span>原型中的 outbox 和回执均为本地模拟；生产环境应使用消息队列、签名回执和幂等消费。</span>
        </div>
      </section>

      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 对账检查项</h3>
          <span class="soft-pill">每日可执行</span>
        </div>
        <div class="check-list">
          <div class="check-item"><i class="check-dot"></i><div><b>已下发未回执</b><span>超过 1 小时未接收或未反馈的任务</span></div></div>
          <div class="check-item"><i class="check-dot"></i><div><b>SLA 超时</b><span>按任务 due_at 判断超时并触发督办</span></div></div>
          <div class="check-item"><i class="check-dot"></i><div><b>Outbox 差异</b><span>任务已下发但无 SENT 消息，需要补发或核实</span></div></div>
          <div class="check-item"><i class="check-dot"></i><div><b>待关闭反馈</b><span>现场已提交反馈，等待审核人员关闭</span></div></div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowRight, Connection, InfoFilled, Refresh } from '@element-plus/icons-vue'
import api from '../api'
import { can } from '../store'
import HelpTip from '../components/HelpTip.vue'

const router = useRouter()
const loading = ref(false)
const reconciling = ref(false)
const retrying = ref(false)
const summary = ref({})
const outbox = ref([])
const reconcileResult = ref(null)
const messageVisible = ref(false)
const activeMessage = ref(null)

const prettyRequest = computed(() => prettyJson(activeMessage.value?.requestJson))
const prettyResponse = computed(() => prettyJson(activeMessage.value?.responseJson))

function prettyJson(value) {
  if (value === null || value === undefined || value === '') return '暂无报文'
  try {
    return JSON.stringify(typeof value === 'string' ? JSON.parse(value) : value, null, 2)
  } catch (error) {
    return String(value)
  }
}

function openMessage(row) {
  activeMessage.value = row
  messageVisible.value = true
}

function goTask() {
  if (!activeMessage.value?.taskNo) return
  router.push({ path: '/tasks', query: { taskNo: activeMessage.value.taskNo } })
}

async function retryActive() {
  if (!activeMessage.value) return
  retrying.value = true
  try {
    await retry(activeMessage.value)
    messageVisible.value = false
  } finally {
    retrying.value = false
  }
}

async function load() {
  loading.value = true
  try {
    const [s, o] = await Promise.all([api.get('/integration/summary'), api.get('/integration/outbox', { params: { limit: 100 } })])
    summary.value = s.data
    outbox.value = o.data
  } finally {
    loading.value = false
  }
}

async function reconcile() {
  reconciling.value = true
  try {
    const { data } = await api.post('/integration/reconcile')
    reconcileResult.value = data
    ElMessage.success('对账完成')
    await load()
  } finally {
    reconciling.value = false
  }
}

async function retry(row) {
  await api.post(`/integration/outbox/${row.id}/retry`)
  ElMessage.success('已重发并更新重试次数')
  await load()
}

onMounted(load)
</script>

<style scoped>
.strong { font-size: 11px; color: var(--ink); }
.sub { margin-top: 3px; font-size: 9px; color: var(--muted); }
.mono { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; }
.reconcile-card { background: radial-gradient(circle at 100% 0%, rgba(15,185,166,0.08), transparent 42%), #fff; }
.reconcile-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
.reconcile-grid div { background: #f9fcfe; border: 1px solid #eef5fa; border-radius: 10px; padding: 11px; }
.reconcile-grid span { display: block; font-size: 10px; color: var(--muted); }
.reconcile-grid b { display: inline-block; margin-top: 5px; font-size: 22px; line-height: 1; color: var(--ink); }
.reconcile-grid b.red { color: #dc2626; }
.reconcile-grid b.green { color: #16a34a; }
.reconcile-grid b.amber { color: #d97706; }
.reconcile-note { margin-top: 11px; padding: 9px 11px; border-radius: 9px; background: #f3fbf9; font-size: 10px; line-height: 1.7; color: #4c7b74; }
.integration-insights { margin-top: 18px; }
.integration-note {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 12px;
  padding: 9px 10px;
  border-radius: 8px;
  background: #f5fafb;
  color: #859ba7;
  font-size: 9px;
  line-height: 1.65;
}
.integration-note .el-icon { color: #24a996; margin-top: 1px; }
@media (max-width: 1100px) { .reconcile-grid { grid-template-columns: repeat(3, 1fr); } }
:deep(.el-table__row) { cursor: pointer; }
.message-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 13px; border-bottom: 1px solid var(--line); }
.message-no { color: var(--ink); font-size: 15px; font-weight: 700; font-family: "Cascadia Code", Consolas, monospace; word-break: break-all; }
.message-head p { margin: 5px 0 0; color: var(--muted); font-size: 11px; }
.message-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
.message-grid > div { padding: 8px 10px; border-radius: 9px; background: #f9fcfe; border: 1px solid #edf3f6; }
.message-grid span { display: block; color: var(--muted-2); font-size: 8px; }
.message-grid b { display: block; margin-top: 4px; color: var(--ink-2); font-size: 10px; word-break: break-all; }
.json-block { margin-top: 12px; }
.json-title { display: flex; align-items: baseline; gap: 8px; margin-bottom: 5px; color: var(--ink); font-size: 11px; font-weight: 600; }
.json-title small { color: var(--muted-2); font-size: 8px; font-family: "Cascadia Code", Consolas, monospace; }
.json-block pre { margin: 0; max-height: 160px; overflow: auto; padding: 10px 12px; border-radius: 9px; background: #0f2137; color: #c9e7e1; font-size: 10px; line-height: 1.6; white-space: pre-wrap; word-break: break-all; }
.message-note { margin-top: 12px; padding: 9px 11px; border-radius: 9px; background: #f5fafb; color: #859ba7; font-size: 9px; line-height: 1.65; }
.empty-link { display: inline-flex; align-items: center; gap: 3px; margin-top: 8px; color: var(--teal-dark); font-size: 10px; font-weight: 600; }
</style>
