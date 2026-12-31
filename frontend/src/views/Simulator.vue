<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">异常仿真推演沙盒</h1>
        <p class="page-sub">
          选择典型违法情景或自定义参数，向指定企业排口实时注入 24 小时监测异常，完整演练「规则命中 → 线索聚合 → AI/JEV 研判 → 风险评分重算」闭环。
        </p>
      </div>
      <div class="page-actions">
        <el-button @click="router.push('/events')">查看事件工作台</el-button>
        <el-button type="primary" :loading="running" @click="runSimulation">
          <el-icon><MagicStick /></el-icon> 立即执行仿真注入
        </el-button>
      </div>
    </div>

    <div class="preset-strip">
      <button
        v-for="preset in overview.presets"
        :key="preset.id"
        type="button"
        class="preset-card"
        :class="{ active: activePresetId === preset.id }"
        @click="applyPreset(preset)"
      >
        <div class="preset-top">
          <b>{{ preset.name }}</b>
          <el-tag
            size="small"
            :type="preset.severity === 'HIGH' ? 'danger' : preset.severity === 'MEDIUM' ? 'warning' : 'info'"
          >
            {{ preset.anomalyType }}
          </el-tag>
        </div>
        <p>{{ preset.desc }}</p>
      </button>
    </div>

    <div class="sim-grid">
      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 仿真参数配置</h3>
          <span class="tiny muted">注入后会真实写入事件与风险画像</span>
        </div>

        <el-form :model="form" label-position="top">
          <el-form-item label="目标企业">
            <el-select v-model="form.enterpriseId" filterable style="width: 100%" @change="onEnterpriseChange">
              <el-option
                v-for="e in overview.enterprises"
                :key="e.id"
                :label="`${e.name}（${e.region} · 风险 ${e.riskScore}）`"
                :value="e.id"
              />
            </el-select>
          </el-form-item>

          <div class="form-2">
            <el-form-item label="监测点位">
              <el-select v-model="form.pointId" style="width: 100%" @change="onPointChange">
                <el-option
                  v-for="p in currentPoints"
                  :key="p.id"
                  :label="`${p.pointName}（${p.pointType}）`"
                  :value="p.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="污染物因子">
              <el-select v-model="form.pollutantCode" style="width: 100%">
                <el-option
                  v-for="p in currentPollutants"
                  :key="p.code"
                  :label="`${p.name}（限值 ${p.limitValue} ${p.unit}）`"
                  :value="p.code"
                />
              </el-select>
            </el-form-item>
          </div>

          <div class="form-2">
            <el-form-item label="异常情景类型">
              <el-select v-model="form.anomalyType" style="width: 100%">
                <el-option label="持续超标排放 (R001)" value="EXCEED" />
                <el-option label="超标后骤降疑似干扰 (R001+R007)" value="POST_EXCEED_DROP" />
                <el-option label="恒值锁定疑似卡滞/造假 (R003)" value="CONSTANT" />
                <el-option label="标记停运仍持续排污 (R005)" value="STATUS" />
                <el-option label="无报备连续断数缺失 (R002)" value="MISSING" />
                <el-option label="工况正常浓度恒零 (R008)" value="ZERO" />
                <el-option label="长期压线贴限值运行 (R009)" value="EDGE" />
                <el-option label="单点剧烈突跃 (R004)" value="JUMP" />
              </el-select>
            </el-form-item>
            <el-form-item label="业务日期">
              <el-input v-model="form.bizDate" placeholder="YYYY-MM-DD" />
            </el-form-item>
          </div>

          <div class="form-3">
            <el-form-item label="起始小时 (0-22)">
              <el-input-number v-model="form.startHour" :min="0" :max="22" style="width: 100%" />
            </el-form-item>
            <el-form-item label="持续小时数">
              <el-input-number v-model="form.durationHours" :min="1" :max="12" style="width: 100%" />
            </el-form-item>
            <el-form-item label="限值倍率">
              <el-input-number
                v-model="form.multiplier"
                :min="0"
                :max="3.5"
                :step="0.1"
                :disabled="form.anomalyType === 'MISSING' || form.anomalyType === 'ZERO'"
                style="width: 100%"
              />
            </el-form-item>
          </div>

          <div class="sim-switch-row">
            <div>
              <b>注入后自动执行 AI + JEV 研判</b>
              <p class="tiny muted">自动匹配法规条款、计算 JEV 校准概率并更新事件可信度</p>
            </div>
            <el-switch v-model="form.runAi" />
          </div>

          <el-button type="primary" size="large" style="width: 100%; margin-top: 14px" :loading="running" @click="runSimulation">
            <el-icon><MagicStick /></el-icon> 运行仿真并重算风险画像
          </el-button>
        </el-form>
      </section>

      <section class="card card-pad">
        <div class="card-head">
          <h3 class="card-title"><span class="dot"></span> 推演结果与 24 小时曲线对比</h3>
          <div v-if="result?.affectedEvent" class="result-links">
            <el-button size="small" type="primary" plain @click="router.push(`/events/${result.affectedEvent.id}`)">
              查看生成事件 {{ result.affectedEvent.eventNo }}
            </el-button>
            <el-button size="small" @click="router.push(`/enterprises/${result.enterprise.id}`)">
              企业画像
            </el-button>
          </div>
        </div>

        <template v-if="result">
          <div class="delta-strip">
            <div class="delta-item">
              <span>目标排口</span>
              <b>{{ result.enterprise.name }} · {{ result.point.pointName }}</b>
            </div>
            <div class="delta-item">
              <span>企业风险分变化</span>
              <b class="mono">
                {{ result.beforeRisk.score }}（{{ result.beforeRisk.level }}） →
                <span :class="{ 'delta-up': result.afterRisk.score > result.beforeRisk.score }">
                  {{ result.afterRisk.score }}（{{ result.afterRisk.level }}）
                </span>
              </b>
            </div>
            <div class="delta-item">
              <span>触发线索 / 优先级</span>
              <b class="mono">{{ result.createdClues.length }} 条 · {{ result.affectedEvent?.priority || '-' }}</b>
            </div>
          </div>

          <EChart :option="chartOption" height="300px" />

          <div class="clue-summary">
            <div v-for="clue in result.createdClues" :key="clue.id" class="sim-clue-item">
              <div class="sim-clue-top">
                <el-tag size="small" :type="clue.severity === 'HIGH' ? 'danger' : clue.severity === 'MEDIUM' ? 'warning' : 'info'">
                  {{ clue.ruleCode }} {{ clue.ruleName }}
                </el-tag>
                <span class="mono tiny muted">{{ clue.startTime }} ~ {{ clue.endTime.slice(11) }}</span>
                <span v-if="aiForClue(clue.id)" class="sim-ai-badge">
                  AI 置信度 {{ aiForClue(clue.id).confidence }}% ·
                  JEV {{ Math.round((aiForClue(clue.id).jev?.risk?.probability || 0) * 100) }}%
                </span>
              </div>
              <p class="sim-clue-ev">{{ clue.evidence?.values?.[0] || clue.evidence?.summary }}</p>
            </div>
          </div>
        </template>

        <div v-else class="empty-block" style="min-height: 360px">
          <el-icon><MagicStick /></el-icon>
          <div>点击上方任意典型情景或左侧「运行仿真」，即可在此查看注入前后的监测曲线与 AI 研判结果</div>
        </div>
      </section>
    </div>

    <div class="card card-pad" style="margin-top: 18px">
      <div class="card-head">
        <h3 class="card-title"><span class="dot"></span> 近期仿真推演记录</h3>
        <span class="tiny muted">共 {{ overview.history.length }} 次仿真记录（自动持久化）</span>
      </div>
      <el-table :data="overview.history" size="small">
        <el-table-column prop="createdAt" label="执行时间" width="168" />
        <el-table-column prop="enterpriseName" label="企业" min-width="170" />
        <el-table-column label="监测点 / 污染物" min-width="180">
          <template #default="{ row }">{{ row.pointName }} · {{ row.pollutantName }}</template>
        </el-table-column>
        <el-table-column prop="anomalyType" label="异常模式" width="145">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ row.anomalyType }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="window" label="注入时段" width="120" />
        <el-table-column label="风险分变化" width="135">
          <template #default="{ row }">
            <span class="mono">{{ row.beforeRisk?.score }} → <b>{{ row.afterRisk?.score }}</b></span>
          </template>
        </el-table-column>
        <el-table-column prop="operator" label="操作人" width="100" />
        <el-table-column label="联动事件" width="150" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.eventId"
              link
              type="primary"
              size="small"
              @click="router.push(`/events/${row.eventId}`)"
            >
              {{ row.eventNo || `事件 #${row.eventId}` }}
            </el-button>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { MagicStick } from '@element-plus/icons-vue'
import api from '../api'
import EChart from '../components/EChart.vue'

const router = useRouter()
const running = ref(false)
const activePresetId = ref('')
const result = ref(null)

const overview = reactive({
  today: '',
  presets: [],
  history: [],
  enterprises: [],
  pollutants: []
})

const form = reactive({
  enterpriseId: '',
  pointId: '',
  pollutantCode: '',
  anomalyType: 'POST_EXCEED_DROP',
  bizDate: '',
  startHour: 2,
  durationHours: 4,
  multiplier: 1.65,
  runAi: true
})

const currentEnterprise = computed(() => overview.enterprises.find((e) => e.id === form.enterpriseId) || overview.enterprises[0])
const currentPoints = computed(() => currentEnterprise.value?.points || [])
const currentPoint = computed(() => currentPoints.value.find((p) => p.id === form.pointId) || currentPoints.value[0])
const currentPollutants = computed(() => {
  const codes = currentPoint.value?.pollutants || []
  return overview.pollutants.filter((p) => codes.includes(p.code))
})

function onEnterpriseChange() {
  activePresetId.value = ''
  const pts = currentPoints.value
  form.pointId = pts[0]?.id || ''
  onPointChange()
}

function onPointChange() {
  const pols = currentPollutants.value
  if (!pols.some((p) => p.code === form.pollutantCode)) {
    form.pollutantCode = pols[0]?.code || ''
  }
}

function applyPreset(preset) {
  activePresetId.value = preset.id
  form.enterpriseId = preset.enterpriseId
  form.pointId = preset.pointId
  form.pollutantCode = preset.pollutantCode
  form.anomalyType = preset.anomalyType
  form.startHour = preset.startHour
  form.durationHours = preset.durationHours
  form.multiplier = preset.multiplier
}

function aiForClue(clueId) {
  return result.value?.aiResults?.find((a) => a.clueId === clueId) || null
}

const chartOption = computed(() => {
  if (!result.value) return {}
  const hours = result.value.afterSeries.map((r) => `${String(r.hour).padStart(2, '0')}:00`)
  const beforeVals = result.value.beforeSeries.map((r) => r.value)
  const afterVals = result.value.afterSeries.map((r) => ({
    value: r.value,
    itemStyle: r.injected ? { color: '#bb4943' } : { color: '#168779' }
  }))
  const limit = result.value.pollutant?.limitValue || 0
  const unit = result.value.pollutant?.unit || ''

  return {
    tooltip: { trigger: 'axis' },
    legend: { top: 0, right: 8, textStyle: { fontSize: 12, color: '#52666e' } },
    grid: { left: 48, right: 20, top: 36, bottom: 28 },
    xAxis: {
      type: 'category',
      data: hours,
      axisLine: { lineStyle: { color: '#d5e2e2' } },
      axisLabel: { color: '#52666e', fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      name: unit,
      nameTextStyle: { color: '#52666e', fontSize: 11 },
      splitLine: { lineStyle: { color: '#eef3f3', type: 'dashed' } },
      axisLabel: { color: '#52666e', fontSize: 11 }
    },
    series: [
      {
        name: '注入前基线',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2, type: 'dashed', color: '#8ca3ab' },
        data: beforeVals
      },
      {
        name: '注入后实测',
        type: 'line',
        smooth: false,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: '#168779' },
        areaStyle: { color: 'rgba(22, 135, 121, 0.08)' },
        data: afterVals,
        markLine: limit
          ? {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#bb4943', type: 'dashed', width: 1.5 },
              label: { formatter: `排放限值 ${limit} ${unit}`, color: '#bb4943', fontSize: 11, position: 'insideEndTop' },
              data: [{ yAxis: limit }]
            }
          : undefined
      }
    ]
  }
})

async function loadOverview() {
  const { data } = await api.get('/simulator/overview')
  overview.today = data.today || new Date().toISOString().slice(0, 10)
  overview.presets = data.presets || []
  overview.history = data.history || []
  overview.enterprises = data.enterprises || []
  overview.pollutants = data.pollutants || []
  if (!form.bizDate) form.bizDate = overview.today
  if (!form.enterpriseId && overview.presets.length) {
    applyPreset(overview.presets[0])
  } else if (!form.enterpriseId && overview.enterprises.length) {
    form.enterpriseId = overview.enterprises[0].id
    onEnterpriseChange()
  }
}

async function runSimulation() {
  running.value = true
  try {
    const { data } = await api.post('/simulator/inject', { ...form })
    result.value = data
    ElMessage.success(`仿真注入完成：生成 ${data.createdClues.length} 条线索并更新企业风险评分`)
    await loadOverview()
  } finally {
    running.value = false
  }
}

onMounted(loadOverview)
</script>

<style scoped>
.preset-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.preset-card {
  text-align: left;
  padding: 13px 15px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fff;
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.preset-card:hover {
  border-color: #9ecac4;
  box-shadow: 0 6px 18px rgba(24, 50, 59, 0.06);
}

.preset-card.active {
  border-color: var(--teal);
  background: #f2faf8;
  box-shadow: 0 0 0 2px rgba(22, 135, 121, 0.12);
}

.preset-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.preset-top b {
  font-size: 13px;
  color: var(--ink);
}

.preset-card p {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--muted);
}

.sim-grid {
  display: grid;
  grid-template-columns: 420px minmax(0, 1fr);
  gap: 16px;
}

.form-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.form-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.sim-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 13px;
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  background: #f8fbfb;
}

.sim-switch-row b {
  font-size: 12.5px;
  color: var(--ink);
}

.sim-switch-row p {
  margin: 2px 0 0;
}

.result-links {
  display: flex;
  align-items: center;
  gap: 8px;
}

.delta-strip {
  display: grid;
  grid-template-columns: 1.4fr 1fr 0.8fr;
  gap: 10px;
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f6faf9;
  border: 1px solid #d9ece8;
}

.delta-item span {
  display: block;
  font-size: 11px;
  color: var(--muted);
}

.delta-item b {
  display: block;
  margin-top: 3px;
  font-size: 13.5px;
  color: var(--ink);
}

.delta-up {
  color: var(--red);
}

.clue-summary {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sim-clue-item {
  padding: 10px 12px;
  border: 1px solid var(--line-soft);
  border-radius: 10px;
  background: #fbfdfd;
}

.sim-clue-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.sim-ai-badge {
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--teal-dark);
  font-variant-numeric: tabular-nums;
}

.sim-clue-ev {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--ink-2);
}

@media (max-width: 1160px) {
  .preset-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sim-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .preset-strip,
  .delta-strip,
  .form-2,
  .form-3 {
    grid-template-columns: 1fr;
  }
}
</style>
