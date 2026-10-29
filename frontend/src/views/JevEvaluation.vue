<template>
  <div class="jev-page">
    <header class="page-head">
      <div>
        <div class="eyebrow">JEV · FEEDBACK CALIBRATION</div>
        <h1>JEV 评估</h1>
        <p>用人工确认、撤销和现场反馈校准 JEV 概率，统计阈值收益；只调阈值，不改模型权重。</p>
      </div>
      <div class="head-actions">
        <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
        <el-button v-if="canTune && data.recommendedThreshold != null" type="primary" :loading="applying" @click="applyRecommended">
          应用推荐阈值 {{ pct(data.recommendedThreshold) }}%
        </el-button>
      </div>
    </header>

    <el-skeleton v-if="loading && !data.sampleSize" :rows="8" animated />

    <template v-else>
      <section v-reveal class="kpis">
        <div v-spotlight class="kpi"><span>已标注样本</span><b><CountUp :value="data.sampleSize || 0" /></b><em>有 JEV 概率且有结论的线索</em></div>
        <div v-spotlight class="kpi"><span>人工认可</span><b class="green"><CountUp :value="data.positives || 0" /></b><em>确认/现场属实</em></div>
        <div v-spotlight class="kpi"><span>撤销/不属实</span><b class="red"><CountUp :value="data.negatives || 0" /></b><em>人工否定</em></div>
        <div class="kpi"><span>一致率</span><b>{{ data.accuracy == null ? '—' : data.accuracy + '%' }}</b><em>概率 50% 分界与人工结论</em></div>
        <div class="kpi"><span>当前阈值</span><b>{{ pct(data.activeThreshold) }}%</b><em>推荐 {{ pct(data.recommendedThreshold) }}%</em></div>
      </section>

      <el-empty v-if="!data.sampleSize" description="还没有足够的已结论线索，先完成确认/撤销或现场反馈" />
      <div v-if="data.recommendationWarning" class="warning-banner">
        {{ data.recommendationWarning }}
      </div>
      <div v-if="data.engines" class="engine-line">
        研判引擎分布：
        <span v-for="(count, engine) in data.engines" :key="engine">{{ engineLabel(engine) }} {{ count }} 条</span>
        。历史种子使用本地启发式（未校准），在线“辅助判断”使用 DeepSeek。
      </div>

      <section v-if="data.sampleSize" v-reveal="{ delay: 80 }" class="grid">
        <div v-reveal v-spotlight class="card">
          <div class="card-head">
            <h3>概率校准分箱</h3>
            <span>每个概率区间的实际人工认可率</span>
          </div>
          <table class="data-table">
            <thead><tr><th>概率区间</th><th>样本</th><th>人工认可</th><th>实际认可率</th></tr></thead>
            <tbody>
              <tr v-for="bin in data.bins" :key="bin.range">
                <td>{{ bin.range }}</td>
                <td>{{ bin.count }}</td>
                <td>{{ bin.positive }}</td>
                <td>
                  <div class="rate-cell">
                    <div class="rate-bar"><i :style="{ width: (bin.rate || 0) + '%' }"></i></div>
                    <span>{{ bin.rate == null ? '—' : bin.rate + '%' }}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-reveal="{ delay: 90 }" v-spotlight class="card">
          <div class="card-head">
            <h3>阈值收益</h3>
            <span>自动处置覆盖率与准确率</span>
          </div>
          <table class="data-table">
            <thead><tr><th>阈值</th><th>自动处置占比</th><th>自动准确率</th><th>复核率</th></tr></thead>
            <tbody>
              <tr v-for="row in data.thresholds" :key="row.threshold" :class="{ recommended: row.threshold === data.recommendedThreshold }">
                <td>
                  {{ pct(row.threshold) }}%
                  <el-tag v-if="row.threshold === data.recommendedThreshold" size="small" type="success" effect="plain">推荐</el-tag>
                  <el-tag v-if="row.threshold === data.activeThreshold" size="small" effect="plain">当前</el-tag>
                </td>
                <td>{{ row.coverage }}%</td>
                <td>{{ row.precision }}%</td>
                <td>{{ (100 - row.coverage).toFixed(1) }}%</td>
              </tr>
            </tbody>
          </table>
          <div class="card-note">
            自动处置 = 概率 ≥ 阈值或 ≤（1 − 阈值）；自动准确率按人工结论核对。应用新阈值后，后续辅助判断立即使用。
          </div>
        </div>
      </section>

      <section v-if="data.samples?.length" v-reveal="{ delay: 140 }" v-spotlight class="card">
        <div class="card-head">
          <h3>最近标注样本</h3>
          <span>最近 {{ data.samples.length }} 条</span>
        </div>
        <table class="data-table">
          <thead><tr><th>线索</th><th>规则</th><th>污染物</th><th>JEV 概率</th><th>人工结论</th><th>状态</th></tr></thead>
          <tbody>
            <tr v-for="item in data.samples" :key="item.clueId">
              <td>#{{ item.clueId }}</td>
              <td>{{ item.ruleCode }}</td>
              <td>{{ item.pollutantCode }}</td>
              <td>{{ pct(item.probability) }}%</td>
              <td><el-tag size="small" :type="item.label === '人工认可' ? 'success' : 'danger'" effect="plain">{{ item.label }}</el-tag></td>
              <td>{{ item.status }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div class="foot-note">{{ data.note }}</div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import api from '../api'
import CountUp from '../components/CountUp.vue'
import { can } from '../store'

const loading = ref(true)
const applying = ref(false)
const data = ref({})
const canTune = computed(() => can('jev:tune'))

function engineLabel(engine) {
  return { llm: 'DeepSeek', heuristic: '本地启发式', typesafe: 'TypeSafe Jev', unavailable: '不可用' }[engine] || engine
}

function pct(value) {
  return value == null ? '—' : Math.round(Number(value) * 100)
}

async function load() {
  loading.value = true
  try {
    const { data: payload } = await api.get('/jev/evaluation')
    data.value = payload
  } catch (error) {
    ElMessage.error('JEV 评估数据加载失败')
  } finally {
    loading.value = false
  }
}

async function applyRecommended() {
  if (data.value.recommendedThreshold == null) return
  applying.value = true
  try {
    const { data: payload } = await api.post('/jev/evaluation/apply', {
      threshold: data.value.recommendedThreshold
    })
    ElMessage.success(`阈值已更新为 ${Math.round(payload.threshold * 100)}%`)
    await load()
  } catch (error) {
    ElMessage.error('阈值应用失败')
  } finally {
    applying.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.jev-page { display: flex; flex-direction: column; gap: 14px; }
.page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.eyebrow { font-size: 10px; letter-spacing: 1.2px; color: #7d8da2; }
.page-head h1 { margin: 4px 0 6px; font-size: 24px; color: var(--ink); }
.page-head p { margin: 0; font-size: 11px; color: #6b7f92; }
.head-actions { display: flex; gap: 8px; }

.kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.kpi { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
.kpi span { font-size: 10px; color: #7d8da2; }
.kpi b { display: block; margin-top: 4px; font-size: 24px; color: var(--ink); line-height: 1.1; }
.kpi b.green { color: #1f7a5c; }
.kpi b.red { color: #b2413a; }
.kpi em { display: block; margin-top: 3px; font-style: normal; font-size: 9px; color: #8a99ad; }

.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
.card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.card-head h3 { margin: 0; font-size: 14px; color: var(--ink); }
.card-head span { font-size: 9px; color: #8a99ad; }
.card-note { margin-top: 10px; font-size: 9px; line-height: 1.7; color: #8a99ad; }
.foot-note { font-size: 9px; color: #9aa8b7; }
.warning-banner { padding: 11px 14px; border: 1px solid #f0ddb8; border-radius: 10px; background: #fffaf0; color: #8a6414; font-size: 11px; line-height: 1.7; }
.engine-line { font-size: 10px; color: #7d8da2; }
.engine-line span { margin-right: 8px; color: #3f5a6e; }

.data-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
.data-table th { text-align: left; padding: 7px 8px; background: #f7fafb; color: #6b7f92; font-weight: 600; border-bottom: 1px solid #e8eef2; }
.data-table td { padding: 7px 8px; border-bottom: 1px solid #f2f6f8; color: #3f5a6e; vertical-align: middle; }
.data-table tr.recommended td { background: #f6fdfb; }
.rate-cell { display: flex; align-items: center; gap: 8px; }
.rate-bar { flex: 1; height: 6px; min-width: 60px; background: #edf4f0; border-radius: 4px; overflow: hidden; }
.rate-bar i { display: block; height: 100%; background: linear-gradient(90deg, #3aa17e, #7fc9a9); transition: width 0.8s var(--ease-out); }

@media (max-width: 1100px) {
  .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .grid { grid-template-columns: 1fr; }
}
@media (max-width: 700px) {
  .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
