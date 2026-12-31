<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">法规标准知识库</h1>
        <p class="page-sub">
          管理固定污染源自动监测执法法规、地方/行业排放限值与质控标准。新增或修订的条款会实时参与 AI 辅助研判的法规检索与依据引用。
        </p>
      </div>
      <div class="page-actions">
        <el-button @click="exportCsv">
          <el-icon><Download /></el-icon> 导出台账 CSV
        </el-button>
        <el-button v-if="can('rule:manage')" type="primary" @click="openCreate">
          <el-icon><Plus /></el-icon> 新增法规/地方标准
        </el-button>
      </div>
    </div>

    <div class="page-kpis">
      <div class="page-kpi">
        <div class="page-kpi-icon"><el-icon><Reading /></el-icon></div>
        <div class="page-kpi-copy">
          <span>收录条款总数</span>
          <b>{{ meta.total }}<small>条</small></b>
          <em>内置国标与自定义扩展合计</em>
        </div>
      </div>
      <div class="page-kpi tone-blue">
        <div class="page-kpi-icon"><el-icon><Document /></el-icon></div>
        <div class="page-kpi-copy">
          <span>技术标准与限值</span>
          <b>{{ standardCount }}<small>条</small></b>
          <em>HJ / GB / DB 等监测与排放规范</em>
        </div>
      </div>
      <div class="page-kpi tone-green">
        <div class="page-kpi-icon"><el-icon><EditPen /></el-icon></div>
        <div class="page-kpi-copy">
          <span>自定义扩展条款</span>
          <b>{{ meta.customCount }}<small>条</small></b>
          <em>持久化落盘，实时进入 AI 检索</em>
        </div>
      </div>
      <div class="page-kpi tone-amber">
        <div class="page-kpi-icon"><el-icon><Link /></el-icon></div>
        <div class="page-kpi-copy">
          <span>AI 累计引用次数</span>
          <b>{{ totalCitations }}<small>次</small></b>
          <em>统计当前全部已研判线索引用</em>
        </div>
      </div>
    </div>

    <div class="card card-pad">
      <div class="filter-bar">
        <el-input
          v-model="filters.keyword"
          placeholder="搜索法规名称、条款号、标题或正文"
          clearable
          style="width: 280px"
          @keyup.enter="load"
          @clear="load"
        />
        <el-select v-model="filters.category" placeholder="全部分类" clearable @change="load">
          <el-option label="法律法规与管理办法" value="法律法规与管理办法" />
          <el-option label="技术标准与限值" value="技术标准与限值" />
        </el-select>
        <el-select v-model="filters.pollutant" placeholder="适用污染物" clearable @change="load">
          <el-option v-for="p in meta.pollutants" :key="p.code" :label="`${p.name} (${p.code})`" :value="p.code" />
        </el-select>
        <el-select v-model="filters.ruleCode" placeholder="关联研判规则" clearable @change="load">
          <el-option v-for="r in meta.rules" :key="r.ruleCode" :label="`${r.ruleCode} ${r.name}`" :value="r.ruleCode" />
        </el-select>
        <el-button type="primary" plain @click="load">检索</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </div>

      <div v-if="loading" class="empty-block">正在加载法规标准条款…</div>

      <div v-else-if="items.length" class="reg-grid">
        <article v-for="item in items" :key="item.id" class="reg-card">
          <div class="reg-head">
            <div class="reg-title-wrap">
              <div class="reg-law-line">
                <span class="reg-law">{{ item.law }}</span>
                <span class="reg-clause mono">{{ item.clause }}</span>
                <el-tag v-if="item.custom" size="small" type="success" effect="plain">自定义</el-tag>
                <el-tag v-else size="small" type="info" effect="plain">内置</el-tag>
              </div>
              <h3 class="reg-title">{{ item.title }}</h3>
            </div>
            <div class="reg-cite">
              <span class="reg-cite-num">{{ item.citationCount || 0 }}</span>
              <span class="reg-cite-label">AI 引用</span>
            </div>
          </div>

          <p class="reg-text">{{ item.text }}</p>

          <div class="reg-meta">
            <div class="reg-meta-left">
              <span>分类：<b>{{ item.category }}</b></span>
              <span>生效：<b>{{ item.effectiveDate || '现行有效' }}</b></span>
              <span>规则：<b class="mono">{{ (item.ruleCodes || []).join(' / ') || '通用' }}</b></span>
              <span>污染物：<b class="mono">{{ (item.pollutants || []).join(' / ') || '全部' }}</b></span>
            </div>
            <div v-if="can('rule:manage')" class="reg-actions">
              <el-button size="small" link type="primary" @click="openEdit(item)">编辑</el-button>
              <el-popconfirm
                v-if="item.custom"
                title="确定删除这条自定义法规条款吗？"
                confirm-button-text="删除"
                cancel-button-text="取消"
                @confirm="removeItem(item)"
              >
                <template #reference>
                  <el-button size="small" link type="danger">删除</el-button>
                </template>
              </el-popconfirm>
            </div>
          </div>
        </article>
      </div>

      <el-empty v-else description="没有匹配的法规或标准条款" />
    </div>

    <el-dialog
      v-model="dialogOpen"
      :title="editingId ? '编辑法规/标准条款' : '新增法规/地方排放标准'"
      width="640px"
    >
      <el-form :model="form" label-width="96px">
        <el-form-item label="法规/标准名" required>
          <el-input v-model="form.law" placeholder="例如：《北京市锅炉大气污染物排放标准》(DB11/139-2015)" />
        </el-form-item>
        <div class="form-row-2">
          <el-form-item label="条款号" required>
            <el-input v-model="form.clause" placeholder="例如：表1 第4.1条" />
          </el-form-item>
          <el-form-item label="生效日期">
            <el-input v-model="form.effectiveDate" placeholder="例如：2024-01-01" />
          </el-form-item>
        </div>
        <div class="form-row-2">
          <el-form-item label="条款标题" required>
            <el-input v-model="form.title" placeholder="例如：燃气锅炉氮氧化物排放限值" />
          </el-form-item>
          <el-form-item label="条款分类">
            <el-select v-model="form.category" style="width: 100%">
              <el-option label="法律法规与管理办法" value="法律法规与管理办法" />
              <el-option label="技术标准与限值" value="技术标准与限值" />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item label="关联规则">
          <el-select v-model="form.ruleCodes" multiple collapse-tags style="width: 100%" placeholder="选择触发此条款的研判规则">
            <el-option v-for="r in meta.rules" :key="r.ruleCode" :label="`${r.ruleCode} ${r.name}`" :value="r.ruleCode" />
          </el-select>
        </el-form-item>
        <el-form-item label="适用污染物">
          <el-select v-model="form.pollutants" multiple style="width: 100%" placeholder="选择适用污染物因子">
            <el-option v-for="p in meta.pollutants" :key="p.code" :label="`${p.name} (${p.code})`" :value="p.code" />
          </el-select>
        </el-form-item>
        <el-form-item label="条款正文" required>
          <el-input
            v-model="form.text"
            type="textarea"
            :rows="4"
            placeholder="输入法规原文或排放限值规定，AI 研判将在匹配线索时直接引用该正文"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存并同步到研判引擎</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Document, Download, EditPen, Link, Plus, Reading } from '@element-plus/icons-vue'
import api from '../api'
import { can } from '../store'
import { downloadCsv } from '../utils/exportCsv'

const route = useRoute()
const loading = ref(false)
const saving = ref(false)
const items = ref([])
const meta = reactive({
  total: 0,
  customCount: 0,
  pollutants: [],
  rules: []
})

const filters = reactive({
  keyword: String(route.query.keyword || ''),
  category: '',
  pollutant: '',
  ruleCode: ''
})

const standardCount = computed(() => items.value.filter((r) => r.category === '技术标准与限值').length)
const totalCitations = computed(() => items.value.reduce((sum, r) => sum + (Number(r.citationCount) || 0), 0))

const dialogOpen = ref(false)
const editingId = ref(null)
const form = reactive({
  law: '',
  clause: '',
  title: '',
  effectiveDate: '',
  category: '技术标准与限值',
  ruleCodes: ['R001'],
  pollutants: ['SO2', 'NOX', 'PM'],
  text: ''
})

async function load() {
  loading.value = true
  try {
    const { data } = await api.get('/regulations', {
      params: {
        keyword: filters.keyword || undefined,
        category: filters.category || undefined,
        pollutant: filters.pollutant || undefined,
        ruleCode: filters.ruleCode || undefined
      }
    })
    items.value = data.items || []
    meta.total = data.total || 0
    meta.customCount = data.customCount || 0
    meta.pollutants = data.pollutants || []
    meta.rules = data.rules || []
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.keyword = ''
  filters.category = ''
  filters.pollutant = ''
  filters.ruleCode = ''
  load()
}

function openCreate() {
  editingId.value = null
  Object.assign(form, {
    law: '',
    clause: '',
    title: '',
    effectiveDate: new Date().toISOString().slice(0, 10),
    category: '技术标准与限值',
    ruleCodes: ['R001'],
    pollutants: ['SO2', 'NOX', 'PM'],
    text: ''
  })
  dialogOpen.value = true
}

function openEdit(item) {
  editingId.value = item.id
  Object.assign(form, {
    law: item.law,
    clause: item.clause,
    title: item.title,
    effectiveDate: item.effectiveDate || '',
    category: item.category || '法律法规与管理办法',
    ruleCodes: [...(item.ruleCodes || [])],
    pollutants: [...(item.pollutants || [])],
    text: item.text
  })
  dialogOpen.value = true
}

async function save() {
  if (!form.law.trim() || !form.clause.trim() || !form.title.trim() || !form.text.trim()) {
    ElMessage.warning('请完整填写法规名称、条款号、标题与正文')
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      await api.put(`/regulations/${editingId.value}`, { ...form })
      ElMessage.success('法规条款已更新')
    } else {
      await api.post('/regulations', { ...form })
      ElMessage.success('已新增法规条款并同步至 AI 研判引擎')
    }
    dialogOpen.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function removeItem(item) {
  await api.delete(`/regulations/${item.id}`)
  ElMessage.success('已删除自定义条款')
  await load()
}

function exportCsv() {
  downloadCsv(
    `法规标准知识库-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      { label: '条款编号', key: 'id' },
      { label: '法规/标准名称', key: 'law' },
      { label: '条款号', key: 'clause' },
      { label: '标题', key: 'title' },
      { label: '分类', key: 'category' },
      { label: '生效日期', key: 'effectiveDate' },
      { label: '关联规则', get: (r) => (r.ruleCodes || []).join(';') },
      { label: '适用污染物', get: (r) => (r.pollutants || []).join(';') },
      { label: 'AI 引用次数', key: 'citationCount' },
      { label: '正文内容', key: 'text' }
    ],
    items.value
  )
}

onMounted(load)
</script>

<style scoped>
.reg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.reg-card {
  display: flex;
  flex-direction: column;
  padding: 16px 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: #fcfefe;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.reg-card:hover {
  border-color: #b7d8d3;
  box-shadow: 0 8px 22px rgba(24, 50, 59, 0.06);
}

.reg-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.reg-title-wrap {
  min-width: 0;
  flex: 1;
}

.reg-law-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 12px;
  color: var(--teal-dark);
  font-weight: 600;
}

.reg-clause {
  color: var(--muted);
  font-weight: 500;
}

.reg-title {
  margin: 6px 0 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.4;
}

.reg-cite {
  flex-shrink: 0;
  min-width: 58px;
  text-align: center;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--teal-soft);
  color: var(--teal-dark);
}

.reg-cite-num {
  display: block;
  font-size: 19px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.reg-cite-label {
  display: block;
  margin-top: 2px;
  font-size: 10px;
  color: var(--muted);
}

.reg-text {
  margin: 11px 0 14px;
  font-size: 13px;
  line-height: 1.75;
  color: var(--ink-2);
  flex: 1;
}

.reg-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
  font-size: 11.5px;
  color: var(--muted);
}

.reg-meta-left {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}

.reg-meta-left b {
  color: var(--ink-2);
  font-weight: 600;
}

.reg-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

@media (max-width: 980px) {
  .reg-grid {
    grid-template-columns: 1fr;
  }
  .form-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
