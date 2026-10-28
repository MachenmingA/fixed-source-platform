<template>
  <div class="perm-page">
    <header class="perm-head">
      <div>
        <div class="eyebrow">ACCESS CONTROL · RBAC</div>
        <h1>角色权限</h1>
        <p>同一套系统按角色下发菜单、页面和操作；后端接口按同一张矩阵校验。当前账号：{{ auth.user?.name }} · {{ auth.user?.roleLabel }}</p>
      </div>
      <el-input v-model="keyword" placeholder="搜索权限或角色" clearable class="perm-search" :prefix-icon="Search" />
    </header>

    <el-skeleton v-if="loading" :rows="8" animated />

    <template v-else>
      <section class="role-cards">
        <div v-for="role in roles" :key="role.key" class="role-card" :class="{ current: role.key === auth.user?.role }">
          <div class="role-top">
            <b>{{ role.label }}</b>
            <span>{{ role.permissions.length }} 项</span>
          </div>
          <p>{{ roleDesc[role.key] }}</p>
          <em v-if="role.key === auth.user?.role">当前登录角色</em>
        </div>
      </section>

      <section class="matrix-card">
        <div class="matrix-title">
          <h3>权限矩阵</h3>
          <span>共 {{ filteredRows.length }} 项权限 · 勾选表示该角色拥有</span>
        </div>
        <div class="matrix-scroll">
          <table class="matrix">
            <thead>
              <tr>
                <th class="perm-col">权限</th>
                <th v-for="role in roles" :key="role.key" :class="{ current: role.key === auth.user?.role }">
                  {{ role.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-for="group in groupedRows" :key="group.label">
                <tr class="group-row">
                  <td :colspan="roles.length + 1">{{ group.label }}</td>
                </tr>
                <tr v-for="row in group.rows" :key="row.key">
                  <td class="perm-cell">
                    <b>{{ row.label }}</b>
                    <code>{{ row.key }}</code>
                  </td>
                  <td v-for="role in roles" :key="role.key" class="mark-cell" :class="{ current: role.key === auth.user?.role }">
                    <el-icon v-if="role.permissions.includes(row.key)" class="yes"><Check /></el-icon>
                    <span v-else class="no">—</span>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, Search } from '@element-plus/icons-vue'
import api from '../api'
import { auth } from '../store'

const loading = ref(true)
const keyword = ref('')
const permissions = ref([])
const roles = ref([])

const roleDesc = {
  analyst: '看数据、跑 AI / JEV 辅助研判，不直接确认线索和派单。',
  reviewer: '审线索、确认或撤销、生成与下发任务、审核反馈和报告。',
  admin: '全量权限，负责规则、采集、数据源、共享平台和权限矩阵。',
  inspector: '只使用工作台和移动核查端，接收任务、取证并反馈。',
  system: '数据交换服务账号，只用于共享平台接口。'
}

const filteredRows = computed(() => {
  const text = keyword.value.trim().toLowerCase()
  if (!text) return permissions.value
  const roleHit = roles.value.some((role) => `${role.label}${role.key}`.toLowerCase().includes(text))
  if (roleHit) return permissions.value
  return permissions.value.filter((item) => `${item.label}${item.key}${item.group}`.toLowerCase().includes(text))
})

const groupedRows = computed(() => {
  const groups = []
  for (const item of filteredRows.value) {
    let group = groups.find((entry) => entry.label === item.group)
    if (!group) {
      group = { label: item.group, rows: [] }
      groups.push(group)
    }
    group.rows.push(item)
  }
  return groups
})

async function load() {
  loading.value = true
  try {
    const { data } = await api.get('/permissions')
    permissions.value = data.permissions || []
    roles.value = data.roles || []
  } catch (error) {
    ElMessage.error('权限矩阵加载失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.perm-page { display: flex; flex-direction: column; gap: 14px; }
.perm-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.eyebrow { font-size: 10px; letter-spacing: 1.2px; color: #7d8da2; }
.perm-head h1 { margin: 4px 0 6px; font-size: 24px; color: var(--ink); }
.perm-head p { margin: 0; font-size: 11px; color: #6b7f92; }
.perm-search { width: 260px; }

.role-cards { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.role-card { position: relative; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 13px 14px; }
.role-card.current { border-color: #9ed4c6; background: #f7fdfa; }
.role-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.role-top b { font-size: 13px; color: var(--ink); }
.role-top span { font-size: 10px; color: #168779; font-weight: 700; }
.role-card p { margin: 6px 0 0; font-size: 10px; line-height: 1.7; color: #7d8da2; }
.role-card em { display: inline-block; margin-top: 8px; font-style: normal; font-size: 9px; color: #168779; }

.matrix-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
.matrix-title { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.matrix-title h3 { margin: 0; font-size: 14px; color: var(--ink); }
.matrix-title span { font-size: 10px; color: #8a99ad; }
.matrix-scroll { margin-top: 10px; overflow: auto; max-height: 62vh; border: 1px solid #eef3f6; border-radius: 9px; }
.matrix { width: 100%; border-collapse: collapse; font-size: 11px; min-width: 760px; }
.matrix thead th {
  position: sticky; top: 0; z-index: 2; background: #f7fafb; color: #5c7286; font-weight: 600;
  padding: 9px 10px; border-bottom: 1px solid #e8eef2; text-align: center; white-space: nowrap;
}
.matrix thead th.current { background: #eef8f4; color: #168779; }
.perm-col { text-align: left !important; width: 44%; }
.group-row td { padding: 7px 10px; background: #fbfcfd; color: #168779; font-size: 10px; font-weight: 700; letter-spacing: 0.4px; }
.perm-cell { padding: 8px 10px; border-top: 1px solid #f2f6f8; }
.perm-cell b { display: block; font-size: 11px; color: var(--ink); font-weight: 600; }
.perm-cell code { font-size: 9px; color: #9aa8b7; }
.mark-cell { text-align: center; border-top: 1px solid #f2f6f8; border-left: 1px solid #f7fafb; }
.mark-cell.current { background: #fbfefd; }
.yes { color: #168779; font-size: 14px; }
.no { color: #ccd8e2; }

@media (max-width: 1200px) {
  .role-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 760px) {
  .role-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .perm-search { width: 100%; }
}
</style>
