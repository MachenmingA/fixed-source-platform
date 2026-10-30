<template>
  <div class="case-page">
    <el-skeleton v-if="loading" :rows="10" animated />

    <template v-else-if="detail">
      <header v-reveal class="case-head">
        <div class="case-back">
          <el-button link @click="router.push('/workbench')">
            <el-icon><ArrowLeft /></el-icon> 返回工作台
          </el-button>
          <span class="case-no">{{ event.eventNo }}</span>
          <el-tag :type="priorityMeta(event.priority).type" effect="dark">{{ event.priority }}</el-tag>
          <el-tag :type="statusMeta(event.status).type" effect="plain">{{ statusMeta(event.status).label }}</el-tag>
        </div>
        <div class="case-title-row">
          <div class="case-title-main">
            <h1>{{ event.title }}</h1>
            <div class="case-meta">
              <span>{{ event.enterpriseName }}</span>
              <span>{{ event.pointName }}</span>
              <span>{{ event.pollutantName }}</span>
              <span>{{ event.startTime }} — {{ event.endTime }}</span>
            </div>
          </div>
          <div class="case-scores">
            <div><em>可信度</em><b><CountUp :value="event.credibility" /></b></div>
            <div><em>风险分</em><b><CountUp :value="event.riskScore" /></b></div>
            <div><em>线索数</em><b><CountUp :value="event.clueCount" /></b></div>
          </div>
        </div>
      </header>

      <div v-reveal="{ delay: 60 }" class="case-flow">
        <el-steps :active="activeStep" finish-status="success" align-center>
          <el-step title="证据形成" description="规则命中" />
          <el-step title="AI / JEV 研判" description="概率与建议" />
          <el-step title="人工确认" description="审核结论" />
          <el-step title="任务下发" description="派单现场" />
          <el-step title="现场反馈" description="取证结果" />
          <el-step title="报告归档" description="闭环" />
        </el-steps>
      </div>

      <div class="case-grid">
        <main class="case-main">
          <div class="section-title">
            <h3>线索与证据</h3>
            <span>{{ clues.length }} 条线索，逐条研判后确认</span>
          </div>

          <article v-for="(clue, index) in clues" :key="clue.id" v-spotlight v-reveal="{ delay: 100 + index * 55 }" class="clue-card">
            <div class="clue-head">
              <div class="clue-tags">
                <el-tag :type="severityMeta(clue.severity).type" size="small">{{ clue.ruleCode }} {{ clue.ruleName }}</el-tag>
                <el-tag :type="statusMeta(clue.status).type" size="small" effect="plain">{{ statusMeta(clue.status).label }}</el-tag>
                <el-tag
                  v-if="clue.ai?.content?.jev?.risk"
                  size="small"
                  effect="plain"
                  :type="clue.ai.content.jev.routing === 'auto' ? 'success' : 'warning'"
                >
                  JEV {{ pct(clue.ai.content.jev.risk.probability) }}% · {{ clue.ai.content.jev.routing === 'auto' ? '可流转' : '建议复核' }}
                </el-tag>
                <span class="clue-time">{{ clue.startTime }} — {{ clue.endTime }}</span>
              </div>
              <div class="clue-btns">
                <el-button v-if="canAssess" size="small" type="warning" plain :loading="pendingKey === `jev-${clue.id}`" @click="runJev(clue)">
                  辅助判断
                </el-button>
                <el-button v-if="canConfirm(clue)" size="small" type="primary" plain @click="confirmClue(clue)">确认线索</el-button>
                <el-button v-if="canConfirm(clue)" size="small" @click="revokeClue(clue)">撤销</el-button>
                <el-button v-if="canCreateTask(clue)" size="small" type="primary" @click="createTask(clue)">生成任务</el-button>
                <el-button
                  v-if="canManageTask && taskForClue(clue)?.status === 'PENDING_DISPATCH'"
                  size="small"
                  type="success"
                  @click="dispatchTask(taskForClue(clue))"
                >
                  下发
                </el-button>
              </div>
            </div>

            <div class="clue-body">
              <div class="evidence-col">
                <div class="mini-title">触发证据</div>
                <div class="metric-row">
                  <span>触发值 <b>{{ fmtNum(clue.triggerValue) }}</b></span>
                  <span>阈值 <b>{{ fmtNum(clue.thresholdValue) }}</b></span>
                  <span>可信度 <b>{{ clue.credibility }}</b></span>
                </div>
                <ul class="evidence-values">
                  <li v-for="value in (clue.evidence?.values || [])" :key="value">{{ value }}</li>
                </ul>
              </div>

              <div class="judge-col">
                <template v-if="clue.ai">
                  <div class="mini-title">
                    AI 辅助研判
                    <span>{{ clue.ai.model }} · {{ clue.ai.promptVersion }}</span>
                  </div>
                  <div v-if="clue.ai.refusal" class="refusal">
                    未检索到可引用条款，AI 已拒答；请人工补充依据后再研判。
                  </div>
                  <p class="ai-text">{{ clue.ai.content?.explanation }}</p>
                  <div v-if="clue.ai.content?.ruleAssessment" class="rule-assess">
                    <div class="rule-assess-head">
                      <b>规则符合性</b>
                      <span>{{ clue.ai.content.ruleAssessment.ruleCode }} · {{ clue.ai.content.ruleAssessment.conclusionLabel }}</span>
                    </div>
                    <p><b>触发条件</b>{{ clue.ai.content.ruleAssessment.triggerCondition }}</p>
                    <p v-if="clue.ai.content.ruleAssessment.legalBasis"><b>规则依据</b>{{ clue.ai.content.ruleAssessment.legalBasis }}</p>
                    <p><b>已具备证据</b>{{ (clue.ai.content.ruleAssessment.evidencePresent || []).join('；') }}</p>
                    <p><b>证据缺口</b>{{ (clue.ai.content.ruleAssessment.evidenceGaps || []).join('；') }}</p>
                    <p v-if="(clue.ai.content.ruleAssessment.exclusionConditions || []).length"><b>排除条件</b>{{ clue.ai.content.ruleAssessment.exclusionConditions.join('；') }}</p>
                    <p v-if="clue.ai.content.ruleAssessment.suggestedDisposition"><b>建议处置</b>{{ clue.ai.content.ruleAssessment.suggestedDisposition }}</p>
                  </div>
                  <JevResult
                    v-if="clue.ai.content?.jev"
                    :jev="clue.ai.content.jev"
                    :fresh="freshClue === clue.id"
                  />
                  <el-collapse v-if="(clue.ai.citations || []).length" class="cite-collapse">
                    <el-collapse-item :title="`引用条款 ${clue.ai.citations.length} 条`" name="citations">
                      <div v-for="citation in clue.ai.citations" :key="citation.id" class="citation">
                        <b>{{ citation.law }} {{ citation.clause }}</b>
                        <p>{{ citation.quote }}</p>
                      </div>
                    </el-collapse-item>
                  </el-collapse>
                  <ul v-if="(clue.ai.content?.suggestions || []).length" class="suggestions">
                    <li v-for="suggestion in clue.ai.content.suggestions" :key="suggestion">{{ suggestion }}</li>
                  </ul>
                  <div v-if="clue.ai.content?.uncertainty" class="uncertainty">
                    {{ clue.ai.content.uncertainty }}
                  </div>
                </template>
                <div v-else class="empty-judge">
                  <el-icon><MagicStick /></el-icon>
                  <span>尚未生成 AI / JEV 研判</span>
                  <el-button v-if="canAssess" size="small" type="warning" plain @click="runJev(clue)">辅助判断</el-button>
                </div>
              </div>
            </div>
          </article>
        </main>

        <aside v-reveal="{ delay: 160 }" class="case-side">
          <div class="side-card">
            <div class="side-title">案件信息</div>
            <dl class="info-list">
              <div><dt>企业</dt><dd>{{ event.enterpriseName }}</dd></div>
              <div><dt>监测点</dt><dd>{{ event.pointName }}<em v-if="event.outletName"> / {{ event.outletName }}</em></dd></div>
              <div><dt>污染物</dt><dd>{{ event.pollutantName }}（{{ event.pollutantCode }}）</dd></div>
              <div><dt>标准限值</dt><dd>{{ event.limitValue }} {{ event.unit }}</dd></div>
              <div><dt>标准依据</dt><dd>{{ event.standardRef || '—' }}</dd></div>
              <div><dt>行业 / 区域</dt><dd>{{ event.industry }} · {{ event.region }}</dd></div>
            </dl>
          </div>

          <div class="side-card">
            <div class="side-title">核查任务</div>
            <div v-if="!tasks.length" class="side-empty">确认线索后可生成核查任务</div>
            <div v-for="task in tasks" :key="task.id" class="task-block">
              <div class="task-head">
                <b>{{ task.taskNo }}</b>
                <el-tag size="small" :type="statusMeta(task.status).type" effect="plain">{{ statusMeta(task.status).label }}</el-tag>
              </div>
              <div class="task-meta">
                <span>{{ task.assignee || '待指派' }}</span>
                <span>截止 {{ task.dueAt || '—' }}</span>
              </div>
              <div v-if="canManageTask" class="task-btns">
                <el-button v-if="task.status === 'PENDING_DISPATCH'" size="small" type="success" @click="dispatchTask(task)">下发</el-button>
                <el-button v-if="['DISPATCHED','IN_PROGRESS'].includes(task.status)" size="small" @click="urgeTask(task)">督办</el-button>
                <el-button v-if="task.status === 'FEEDBACK'" size="small" type="primary" @click="closeTask(task)">关闭任务</el-button>
              </div>
            </div>
          </div>

          <div v-if="taskDetail?.feedback" class="side-card">
            <div class="side-title">现场反馈</div>
            <dl class="info-list">
              <div><dt>反馈人</dt><dd>{{ taskDetail.feedback.inspector }}</dd></div>
              <div><dt>时间</dt><dd>{{ taskDetail.feedback.submittedAt }}</dd></div>
              <div><dt>结果</dt><dd>{{ taskDetail.feedback.result }}</dd></div>
              <div><dt>问题</dt><dd>{{ taskDetail.feedback.problem || '—' }}</dd></div>
              <div><dt>处置</dt><dd>{{ taskDetail.feedback.disposal || '—' }}</dd></div>
            </dl>
            <a v-if="taskDetail.feedback.attachmentUrl" :href="taskDetail.feedback.attachmentUrl" target="_blank" rel="noopener" class="feedback-link">
              查看取证照片
            </a>
          </div>

          <div class="side-card">
            <div class="side-title">报告</div>
            <div v-if="report" class="report-row">
              <span>{{ report.reportNo }}</span>
              <el-button link type="primary" @click="openReport">查看报告</el-button>
            </div>
            <div v-else class="side-empty">反馈审核后可生成核查报告</div>
          </div>
        </aside>
      </div>

      <div v-reveal="{ delay: 220 }" class="case-actions">
        <div class="action-info">
          <b>当前环节：{{ stepInfo.title }}</b>
          <span>{{ stepInfo.hint }}</span>
        </div>
        <div class="action-btns">
          <el-button v-if="can('mobile:task')" @click="openMobile">
            <el-icon><Iphone /></el-icon> 打开移动端
          </el-button>
          <el-button
            v-if="canReview && firstPendingClue"
            type="primary"
            :loading="pendingKey === 'confirm-first'"
            @click="confirmClue(firstPendingClue)"
          >
            确认首条线索
          </el-button>
          <el-button
            v-if="canManageTask && nextConfirmedClue"
            type="primary"
            :loading="pendingKey === 'create-first'"
            @click="createTask(nextConfirmedClue)"
          >
            生成任务
          </el-button>
          <el-button
            v-if="canManageTask && pendingDispatchTask"
            type="success"
            :loading="pendingKey === 'dispatch-first'"
            @click="dispatchTask(pendingDispatchTask)"
          >
            下发任务
          </el-button>
          <el-button
            v-if="canManageTask && activeTask"
            :loading="pendingKey === 'urge-first'"
            @click="urgeTask(activeTask)"
          >
            督办
          </el-button>
          <el-button
            v-if="canManageTask && feedbackTask"
            type="success"
            :loading="pendingKey === 'close-first'"
            @click="closeTask(feedbackTask)"
          >
            关闭任务
          </el-button>
          <el-button
            v-if="canReport && canGenerateReport"
            type="primary"
            :loading="pendingKey === 'report'"
            @click="report ? openReport() : generateReport()"
          >
            <el-icon><Document /></el-icon> {{ report ? '查看报告' : '生成报告' }}
          </el-button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, Document, Iphone, MagicStick } from '@element-plus/icons-vue'
import api from '../api'
import CountUp from '../components/CountUp.vue'
import JevResult from '../components/JevResult.vue'
import { can } from '../store'
import { fmtNum, priorityMeta, severityMeta, statusMeta } from '../utils/labels'

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const detail = ref(null)
const pendingKey = ref('')
const freshClue = ref(null)
const taskDetail = ref(null)
const report = ref(null)

const canAssess = computed(() => can('event:assess'))
const canReview = computed(() => can('event:review'))
const canManageTask = computed(() => can('task:manage'))
const canReport = computed(() => can('report:generate'))
const event = computed(() => detail.value?.event || {})
const clues = computed(() => detail.value?.clues || [])
const tasks = computed(() => detail.value?.tasks || [])

const firstPendingClue = computed(() => clues.value.find((clue) => clue.status === 'PENDING'))
const nextConfirmedClue = computed(() => clues.value.find((clue) => clue.status === 'CONFIRMED' && !taskForClue(clue)))
const pendingDispatchTask = computed(() => tasks.value.find((task) => task.status === 'PENDING_DISPATCH'))
const activeTask = computed(() => tasks.value.find((task) => ['DISPATCHED', 'IN_PROGRESS'].includes(task.status)))
const feedbackTask = computed(() => tasks.value.find((task) => task.status === 'FEEDBACK'))
const canGenerateReport = computed(() => ['FEEDBACK', 'CLOSED'].includes(event.value.status) || Boolean(feedbackTask.value))

const activeStep = computed(() => {
  const status = event.value.status
  if (status === 'CLOSED') return 6
  if (status === 'FEEDBACK') return 5
  if (status === 'DISPATCHED') return 4
  if (status === 'CONFIRMED') return 3
  return clues.value.some((clue) => !clue.ai) ? 1 : 2
})

const stepInfo = computed(() => {
  const steps = [
    { title: '证据形成', hint: '线索证据已入库，等待生成 AI / JEV 研判。' },
    { title: 'AI / JEV 研判', hint: '对本条线索跑一次辅助判断，先看概率、建议处置和风险等级。' },
    {
      title: '人工确认',
      hint: canReview.value ? '核对证据与 JEV 结论后，确认有效线索或撤销误报。' : '等待审核人员确认线索，当前角色只读。'
    },
    { title: '任务下发', hint: '确认后的线索可生成核查任务，并下发到移动端。' },
    { title: '现场反馈', hint: '现场人员接收任务、拍照取证并提交反馈，可督办超时任务。' },
    { title: '报告归档', hint: '审核反馈并关闭任务，由证据、研判和反馈生成核查报告。' }
  ]
  return steps[Math.min(activeStep.value, steps.length - 1)]
})

function pct(value) {
  return Math.round((Number(value) || 0) * 100)
}

function taskForClue(clue) {
  return tasks.value.find((task) => Number(task.clueId) === Number(clue.id))
}

function canConfirm(clue) {
  return canReview.value && clue.status === 'PENDING'
}

function canCreateTask(clue) {
  return canManageTask.value && clue.status === 'CONFIRMED' && !taskForClue(clue)
}

async function load() {
  if (!detail.value) loading.value = true
  try {
    const { data } = await api.get(`/events/${route.params.id}`)
    if (!data) {
      ElMessage.error('事件不存在')
      router.replace('/events')
      return
    }
    detail.value = data
    await loadExtras()
  } catch (error) {
    ElMessage.error('案件加载失败')
  } finally {
    loading.value = false
  }
}

async function loadExtras() {
  const latest = tasks.value[0]
  taskDetail.value = null
  if (latest) {
    try {
      const { data } = await api.get(`/inspection-tasks/${latest.id}`)
      taskDetail.value = data
    } catch (error) {
      taskDetail.value = null
    }
  }
  report.value = null
  try {
    const { data } = await api.get('/reports')
    report.value = (data || []).find((item) => Number(item.eventId) === Number(event.value.id)) || null
  } catch (error) {
    report.value = null
  }
}

async function runAction(key, action, successText) {
  if (pendingKey.value) return
  pendingKey.value = key
  try {
    await action()
    if (successText) ElMessage.success(successText)
    await load()
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '操作失败，请稍后重试')
  } finally {
    pendingKey.value = ''
  }
}

async function runJev(clue) {
  if (pendingKey.value) return
  pendingKey.value = `jev-${clue.id}`
  try {
    const { data } = await api.post(`/clues/${clue.id}/ai-assessment`)
    const jev = data.assessment?.jev
    ElMessage.success(
      `辅助判断完成：成立概率 ${pct(jev?.risk?.probability)}% · ${jev?.routing === 'auto' ? '可自动流转' : '建议人工复核'}`
    )
    freshClue.value = clue.id
    await load()
    window.setTimeout(() => {
      if (freshClue.value === clue.id) freshClue.value = null
    }, 2600)
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '辅助判断失败，请稍后重试')
  } finally {
    pendingKey.value = ''
  }
}

function confirmClue(clue) {
  runAction('confirm-first', () => api.post(`/clues/${clue.id}/confirm`, { status: 'CONFIRMED', note: '审核通过，转入核查' }), '线索已确认')
}

async function revokeClue(clue) {
  try {
    await ElMessageBox.confirm('撤销后该线索不再进入任务，确定撤销？', '撤销线索', {
      type: 'warning',
      confirmButtonText: '确定撤销',
      cancelButtonText: '取消'
    })
  } catch (error) {
    return
  }
  runAction(`revoke-${clue.id}`, () => api.post(`/clues/${clue.id}/confirm`, { status: 'REVOKED', note: '证据不足，人工撤销' }), '线索已撤销')
}

function createTask(clue) {
  runAction('create-first', () => api.post('/inspection-tasks', { clueId: clue.id }), '核查任务已生成')
}

function dispatchTask(task) {
  runAction('dispatch-first', () => api.post(`/inspection-tasks/${task.id}/dispatch`), '任务已下发到移动端')
}

function urgeTask(task) {
  runAction('urge-first', () => api.post(`/inspection-tasks/${task.id}/urge`), '已督办')
}

async function closeTask(task) {
  try {
    await ElMessageBox.confirm('确认现场反馈已审核，关闭该任务？', '关闭任务', {
      type: 'warning',
      confirmButtonText: '关闭任务',
      cancelButtonText: '取消'
    })
  } catch (error) {
    return
  }
  runAction('close-first', () => api.post(`/inspection-tasks/${task.id}/close`), '任务已关闭')
}

function generateReport() {
  runAction('report', async () => {
    const { data } = await api.post(`/events/${event.value.id}/report`)
    window.open(`/reports/${data.id}`, '_blank')
  }, '报告已生成')
}

function openReport() {
  if (report.value) window.open(`/reports/${report.value.id}`, '_blank')
}

function openMobile() {
  window.open('/m/tasks', '_blank')
}

onMounted(load)
</script>

<style scoped>
.case-page { display: flex; flex-direction: column; gap: 14px; padding-bottom: 76px; }
.case-head { background: #fff; border: 1px solid var(--line); border-radius: 13px; padding: 16px 18px; }
.case-back { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.case-no { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; color: #7d8da2; }
.case-title-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-top: 10px; flex-wrap: wrap; }
.case-title-main h1 { margin: 0; font-size: 24px; color: var(--ink); letter-spacing: 0.3px; }
.case-meta { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 8px; font-size: 11px; color: #6b7f92; }
.case-scores { display: flex; gap: 18px; }
.case-scores div { text-align: right; }
.case-scores em { display: block; font-style: normal; font-size: 9px; color: #8a99ad; }
.case-scores b { font-size: 20px; color: var(--ink); }

.case-flow { background: #fff; border: 1px solid var(--line); border-radius: 13px; padding: 16px 12px 12px; overflow-x: auto; }
.case-flow :deep(.el-step__title) { font-size: 12px; }
.case-flow :deep(.el-step__description) { font-size: 9px; }

.case-grid { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 14px; align-items: start; }
.case-main { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.section-title { display: flex; align-items: baseline; gap: 10px; }
.section-title h3 { margin: 0; font-size: 15px; color: var(--ink); }
.section-title span { font-size: 10px; color: #8a99ad; }

.clue-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 13px 15px; }
.clue-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.clue-tags { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.clue-time { font-size: 10px; color: #8a99ad; }
.clue-btns { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }

.clue-body { display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 12px; margin-top: 12px; }
.evidence-col { background: #f9fcfe; border: 1px solid #eef5fa; border-radius: 10px; padding: 11px; }
.judge-col { background: #f6fdfb; border: 1px solid #e8f5ef; border-radius: 10px; padding: 11px; min-width: 0; }
.mini-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10px; font-weight: 700; color: #496174; }
.mini-title span { font-size: 9px; font-weight: 400; color: #8a99ad; }
.metric-row { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 8px; font-size: 10px; color: #6b7f92; }
.metric-row b { color: var(--ink); font-size: 13px; }
.evidence-values { margin: 8px 0 0; padding-left: 15px; font-size: 10px; line-height: 1.8; color: #5c7286; }
.ai-text { margin: 7px 0 0; font-size: 11px; line-height: 1.8; color: #496174; }
.rule-assess { margin-top: 9px; padding: 9px 10px; border-radius: 8px; background: #fff; border: 1px solid #e6f1ec; }
.rule-assess-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 10px; color: #496174; }
.rule-assess-head span { font-size: 9px; color: #23756d; background: #f0faf8; border-radius: 999px; padding: 2px 7px; }
.rule-assess p { margin: 5px 0 0; font-size: 10px; line-height: 1.7; color: #5c7286; }
.rule-assess p b { margin-right: 5px; color: #496174; }
.refusal { margin-top: 7px; padding: 6px 8px; border-radius: 6px; background: #fff8ec; color: #a16a15; font-size: 10px; }
.cite-collapse { margin-top: 8px; border: none; }
.cite-collapse :deep(.el-collapse-item__header) { height: 28px; font-size: 10px; color: #6b7f92; border: none; background: transparent; }
.cite-collapse :deep(.el-collapse-item__wrap) { border: none; background: transparent; }
.citation { padding: 6px 0; }
.citation b { font-size: 10px; color: var(--ink); }
.citation p { margin: 4px 0 0; font-size: 10px; line-height: 1.7; color: #6b7f92; }
.suggestions { margin: 8px 0 0; padding-left: 15px; font-size: 10px; line-height: 1.8; color: #5c7286; }
.uncertainty { margin-top: 7px; padding: 6px 8px; border-radius: 6px; background: #fffaf0; color: #8b7d61; font-size: 9px; line-height: 1.6; }
.empty-judge { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; min-height: 120px; color: #9aa8bb; font-size: 10px; }
.empty-judge .el-icon { font-size: 22px; }

.case-side { display: flex; flex-direction: column; gap: 10px; position: sticky; top: 14px; }
.side-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 13px 15px; }
.side-title { font-size: 12px; font-weight: 700; color: var(--ink); }
.info-list { margin: 9px 0 0; display: flex; flex-direction: column; gap: 7px; }
.info-list div { display: flex; gap: 10px; font-size: 10px; }
.info-list dt { flex: 0 0 62px; color: #8a99ad; }
.info-list dd { margin: 0; color: #496174; line-height: 1.6; word-break: break-all; }
.info-list em { font-style: normal; color: #8a99ad; }
.side-empty { margin-top: 8px; font-size: 10px; color: #9aa8b7; }
.task-block { margin-top: 9px; padding-top: 9px; border-top: 1px dashed #eef3f6; }
.task-block:first-of-type { border-top: none; padding-top: 0; }
.task-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--ink); }
.task-meta { display: flex; justify-content: space-between; gap: 8px; margin-top: 4px; font-size: 9px; color: #8a99ad; }
.task-btns { display: flex; gap: 6px; margin-top: 7px; }
.report-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; font-size: 10px; color: #496174; }
.feedback-link { display: inline-block; margin-top: 8px; font-size: 10px; color: #168779; }

.case-actions {
  position: sticky; bottom: 0; z-index: 20; margin-top: 4px;
  display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
  padding: 11px 16px; border: 1px solid var(--line); border-radius: 12px;
  background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(6px);
  box-shadow: 0 -6px 18px rgba(21, 52, 74, 0.07);
}
.action-info { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.action-info b { font-size: 12px; color: var(--ink); }
.action-info span { font-size: 10px; color: #8a99ad; }
.action-btns { display: flex; gap: 8px; flex-wrap: wrap; }

.case-head, .case-flow, .clue-card { transition: border-color var(--motion-base) ease, box-shadow var(--motion-base) var(--ease-out); }
.clue-card:hover { border-color: #cfe4df; box-shadow: 0 12px 28px rgba(21, 52, 74, 0.08); }
.case-actions { animation: action-rise 0.55s var(--ease-out) both; }
@keyframes action-rise {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}
.case-flow :deep(.el-step__head.is-process .el-step__icon) {
  box-shadow: 0 0 0 6px rgba(22, 135, 121, 0.1);
  animation: step-pulse 2.4s ease-in-out infinite;
}
@keyframes step-pulse {
  0%, 100% { box-shadow: 0 0 0 4px rgba(22, 135, 121, 0.08); }
  50% { box-shadow: 0 0 0 9px rgba(22, 135, 121, 0.16); }
}

@media (max-width: 1200px) {
  .case-grid { grid-template-columns: 1fr; }
  .case-side { position: static; flex-direction: row; flex-wrap: wrap; }
  .side-card { flex: 1 1 260px; }
}
@media (max-width: 900px) {
  .clue-body { grid-template-columns: 1fr; }
  .case-scores { gap: 12px; }
}
@media (max-width: 640px) {
  .case-page { padding-bottom: 120px; }
  .case-title-main h1 { font-size: 19px; }
  .case-scores b { font-size: 17px; }
  .case-actions { position: fixed; left: 12px; right: 12px; bottom: 10px; }
}
</style>
