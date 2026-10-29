<template>
  <div class="jev-card" :class="{ fresh }">
    <div class="jev-head">
      <b>JEV 量化研判</b>
      <el-tag size="small" effect="plain" :type="jev.routing === 'auto' ? 'success' : 'warning'">
        {{ jev.routing === 'auto' ? '建议自动流转' : '建议人工复核' }}
      </el-tag>
      <HelpTip text="概率达到阈值才建议自动流转；落在中间区间或引擎降级时提示人工复核。" />
      <span class="jev-engine">
        {{ engineName }} · 阈值 {{ pct(jev.threshold) }}%
        <HelpTip text="阈值（默认 80%）是自动流转与人工复核的分界线。" />
      </span>
    </div>

    <div v-if="jev.risk" class="jev-line">
      <span class="jev-label">线索成立概率</span>
      <HelpTip text="JEV 对「该线索是否需要现场核查」给出的概率，0–100%，不是违法认定结论。" />
      <div class="jev-bar"><i :style="{ width: pct(jev.risk.probability) + '%' }"></i></div>
      <b>{{ pct(jev.risk.probability) }}%</b>
      <span class="jev-conf">置信 {{ pct(jev.risk.confidence) }}%</span>
    </div>

    <div v-if="jev.action" class="jev-line">
      <span class="jev-label">推荐处置 <HelpTip text="JEV 给出的处置选项；标「建议人工判断」时说明模型无法稳定选择。" /></span>
      <b>{{ jev.action.selectedLabel }}</b>
      <span class="jev-conf">置信 {{ pct(jev.action.confidence) }}%</span>
      <span v-if="jev.action.routing === 'review'" class="jev-review">建议人工判断</span>
    </div>

    <div v-if="jev.level" class="jev-line">
      <span class="jev-label">风险等级 <HelpTip text="JEV 给出的风险档位与分值范围，用于排序参考，不是违法定性。" /></span>
      <b>{{ jev.level.label }}</b>
      <span class="jev-conf">
        {{ jev.level.value }} / {{ jev.level.max }} · 置信 {{ pct(jev.level.confidence) }}%
      </span>
    </div>

    <div v-if="jev.historyCases?.length" class="jev-line">
      <span class="jev-label">参考案例</span>
      <el-tooltip placement="top" popper-class="help-tip-popper">
        <template #content>
          <div v-for="item in jev.historyCases" :key="item.id" class="case-tip">{{ item.summary }}</div>
        </template>
        <span class="jev-case-link">{{ jev.historyCases.length }} 条已确认/撤销案例</span>
      </el-tooltip>
    </div>

    <div v-if="jev.fellBack" class="jev-warn">
      {{ jev.fallbackReason || 'JEV 已降级为本地引擎' }}
    </div>

    <div class="jev-note">
      概率由 {{ engineName }} 生成{{ jev.calibrated ? '，已校准' : '，未做统计校准' }}，仅供人工复核参考。
      <HelpTip text="未做统计校准：概率只能作参考，不能当作违法认定依据。" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import HelpTip from './HelpTip.vue'

const props = defineProps({
  jev: { type: Object, required: true },
  fresh: { type: Boolean, default: false }
})

const engineName = computed(() => {
  const names = { typesafe: 'TypeSafe Jev', llm: 'DeepSeek Flash', heuristic: '本地启发式' }
  return names[props.jev?.engine] || props.jev?.engine || '未知引擎'
})

function pct(value) {
  return Math.round((Number(value) || 0) * 100)
}
</script>

<style scoped>
.jev-card { margin-top: 10px; border: 1px solid #d9ece5; background: #fff; border-radius: 9px; padding: 9px 10px; }
.jev-head { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 10px; color: #245b4d; }
.jev-head b { font-size: 11px; white-space: nowrap; }
.jev-engine { flex-basis: 100%; margin-top: 1px; font-size: 9px; color: #8a99ad; }
.jev-line { display: flex; align-items: center; gap: 8px; margin-top: 7px; font-size: 10px; color: #3f5a6e; }
.jev-label { width: 64px; flex-shrink: 0; color: #7d8da2; }
.jev-bar { flex: 1; height: 6px; background: #edf4f0; border-radius: 4px; overflow: hidden; }
.jev-bar i { display: block; height: 100%; background: linear-gradient(90deg, #3aa17e, #7fc9a9); border-radius: 4px; transition: width 0.9s var(--ease-out); }
.jev-line b { font-size: 11px; color: #1f4e3f; }
.jev-conf { font-size: 9px; color: #8a99ad; }
.jev-review { font-size: 9px; color: #b7791f; }
.jev-case-link { font-size: 10px; color: #168779; cursor: help; text-decoration: underline dotted; }
.case-tip { margin-bottom: 4px; }
.jev-warn { margin-top: 7px; font-size: 9px; color: #b45309; background: #fffbeb; border-radius: 6px; padding: 5px 7px; line-height: 1.6; }
.jev-note { margin-top: 6px; font-size: 9px; color: #9aa8b7; line-height: 1.6; }
.jev-card.fresh { animation: jevGlow 2.6s ease; }
@keyframes jevGlow {
  0% { box-shadow: 0 0 0 0 rgba(58, 161, 126, 0.4); }
  70% { box-shadow: 0 0 0 10px rgba(58, 161, 126, 0); }
  100% { box-shadow: 0 0 0 0 rgba(58, 161, 126, 0); }
}
</style>
