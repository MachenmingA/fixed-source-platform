<template>
  <div class="settings-page">
    <header class="page-head">
      <div>
        <div class="eyebrow">SYSTEM SETTINGS · DATABASE DRIVEN</div>
        <h1>系统设置</h1>
        <p>角色权限和功能开关保存在数据库；保存后接口鉴权立即生效，前端重新获取身份后同步菜单和路由。</p>
      </div>
      <el-button :loading="loading" @click="load"><el-icon><Refresh /></el-icon> 刷新</el-button>
    </header>

    <div class="guide-bar">
      <div class="guide-main">
        <span class="guide-kicker">配置顺序建议</span>
        <b>{{ canManage ? '先核对角色权限，再调整功能开关' : '当前角色只能查看配置，无法修改' }}</b>
        <p>权限和开关保存后立即生效，无需重启服务；数据存储页可查看权限与开关的落库位置。</p>
      </div>
      <div class="guide-actions">
        <el-button :type="tab === 'rbac' ? 'primary' : 'default'" @click="tab = 'rbac'">角色权限</el-button>
        <el-button :type="tab === 'features' ? 'primary' : 'default'" @click="tab = 'features'">功能开关</el-button>
        <el-button :type="tab === 'storage' ? 'primary' : 'default'" @click="tab = 'storage'">数据存储</el-button>
      </div>
    </div>

    <el-skeleton v-if="loading && !roles.length" :rows="8" animated />

    <el-tabs v-else v-model="tab" v-reveal class="settings-tabs">
      <el-tab-pane label="角色权限" name="rbac">
        <div class="pane-head">
          <div>
            <b>权限矩阵</b>
            <span>数据库表 role_permission；共 {{ permissions.length }} 个权限点。管理员固定拥有全部权限，不可修改；其他角色可调整。</span>
          </div>
          <div class="pane-actions">
            <el-button :disabled="!canManage" :loading="resetting" @click="resetDefaults">恢复默认</el-button>
            <el-button type="primary" :disabled="!canManage" :loading="savingRoles" @click="saveRoles">保存权限</el-button>
          </div>
        </div>

        <div class="matrix-scroll">
          <table class="matrix">
            <thead>
              <tr>
                <th class="perm-col">权限</th>
                <th v-for="role in roles" :key="role.key">
                  <b>{{ role.label }}</b>
                  <span>{{ selected[role.key]?.length || 0 }} 项</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-for="group in groupedPermissions" :key="group.label">
                <tr class="group-row">
                  <td :colspan="roles.length + 1">{{ group.label }}</td>
                </tr>
                <tr v-for="permission in group.rows" :key="permission.key">
                  <td class="perm-cell">
                    <b>{{ permission.label }}</b>
                    <code>{{ permission.key }}</code>
                  </td>
                  <td v-for="role in roles" :key="role.key" class="check-cell">
                    <el-checkbox
                      :model-value="isChecked(role.key, permission.key)"
                      :disabled="!canManage || isLocked(role.key, permission.key)"
                      @change="toggle(role.key, permission.key)"
                    />
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <div v-if="!canManage" class="pane-note">当前角色只能查看设置，不能修改。</div>
      </el-tab-pane>

      <el-tab-pane label="功能开关" name="features">
        <div class="feature-grid">
          <div v-spotlight class="feature-card">
            <div>
              <b>JEV 辅助判断</b>
              <p>关闭后后端不再调用 JEV，线索研判只保留法规解释；设置为数据库 app_setting 的 feature.jevAssist。</p>
            </div>
            <el-switch v-model="features.jevAssist" :disabled="!canManage" />
          </div>
          <div v-spotlight class="feature-card">
            <div>
              <b>允许自动流转建议</b>
              <p>关闭后 JEV 只给概率和处置建议，所有结果强制标记为“建议人工复核”；对应 feature.jevAutoRoute。</p>
            </div>
            <el-switch v-model="features.jevAutoRoute" :disabled="!canManage" />
          </div>
        </div>
        <div class="pane-actions right">
          <el-button type="primary" :disabled="!canManage" :loading="savingFeatures" @click="saveFeatures">保存开关</el-button>
        </div>
        <div class="pane-note">开关保存后立即生效，不需要重启服务；JEV 评估页的阈值仍由 JEV 评估页单独管理。</div>
      </el-tab-pane>

      <el-tab-pane label="数据存储" name="storage">
        <div class="storage-grid">
          <div class="storage-card">
            <div class="storage-title">本地原子持久化状态</div>
            <p class="storage-desc">
              所有人工确认、任务派发与反馈、法规标准修订、异常仿真注入、角色权限和审计日志均自动防抖并原子写入磁盘快照文件，服务重启后自动恢复。
            </p>
            <div class="storage-kv">
              <div><span>存储引擎</span><b>{{ persistence.enabled ? '原子 JSON 持久化' : '内存模式' }}</b></div>
              <div><span>持久化文件</span><b class="mono">{{ persistence.storagePath || 'data/state.json' }}</b></div>
              <div><span>最近同步时间</span><b class="mono">{{ persistence.lastSavedAt || '实时待写入' }}</b></div>
              <div><span>当前数据规模</span><b class="mono">{{ persistence.auditCount || 0 }} 条审计 · {{ persistence.regulationCount || 0 }} 条法规 · {{ persistence.simulationCount || 0 }} 次仿真</b></div>
            </div>
            <div class="storage-actions">
              <el-button type="primary" plain :loading="exportingSnapshot" @click="downloadSnapshot">
                <el-icon><Download /></el-icon> 导出完整数据快照 (JSON)
              </el-button>
              <el-button @click="router.push('/audit')">
                <el-icon><Tickets /></el-icon> 查看合规审计日志
              </el-button>
              <el-button v-if="canManage" type="danger" plain :loading="resettingDemo" @click="resetDemo">
                重置演示基准数据
              </el-button>
            </div>
          </div>

          <div class="storage-card">
            <div class="storage-title">逻辑存储结构与权限表说明</div>
            <ul>
              <li><code>app_role</code>：角色定义（审核人员、分析人员、现场人员、数据共享、管理员）。</li>
              <li><code>app_permission</code>：权限点及分组，用于设置页展示与菜单可见性控制。</li>
              <li><code>role_permission</code>：角色与权限的实际绑定，后端拦截器每次鉴权实时校验。</li>
              <li><code>app_setting</code>：功能开关（JEV 辅助判断、自动流转建议）与校准阈值。</li>
            </ul>
            <div class="storage-meta">
              当前账号：{{ auth.user?.name }} · {{ auth.user?.roleLabel }} · 当前 {{ mine.length }} 个权限点。
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Download, Refresh, Tickets } from '@element-plus/icons-vue'
import api from '../api'
import { auth, can, setPermissions } from '../store'

const router = useRouter()
const tab = ref('rbac')
const loading = ref(true)
const savingRoles = ref(false)
const savingFeatures = ref(false)
const resetting = ref(false)
const exportingSnapshot = ref(false)
const resettingDemo = ref(false)
const roles = ref([])
const permissions = ref([])
const selected = reactive({})
const mine = ref([])
const features = reactive({ jevAssist: true, jevAutoRoute: true })
const persistence = reactive({
  enabled: true,
  storagePath: 'data/state.json',
  lastSavedAt: '',
  auditCount: 0,
  regulationCount: 0,
  simulationCount: 0
})

const canManage = computed(() => can('permission:manage'))

const groupedPermissions = computed(() => {
  const groups = []
  for (const permission of permissions.value) {
    let group = groups.find((item) => item.label === permission.group)
    if (!group) {
      group = { label: permission.group, rows: [] }
      groups.push(group)
    }
    group.rows.push(permission)
  }
  return groups
})

function isChecked(roleKey, permissionKey) {
  return (selected[roleKey] || []).includes(permissionKey)
}

function isLocked(roleKey, permissionKey) {
  return roleKey === 'admin'
}

function toggle(roleKey, permissionKey) {
  const list = selected[roleKey]
  if (!list) return
  const index = list.indexOf(permissionKey)
  if (index >= 0) list.splice(index, 1)
  else list.push(permissionKey)
}

async function load() {
  loading.value = true
  try {
    const { data } = await api.get('/settings')
    roles.value = data.roles || []
    permissions.value = data.permissions || []
    mine.value = data.mine || []
    Object.assign(features, data.features || {})
    Object.assign(persistence, data.persistence || {})
    for (const role of roles.value) {
      selected[role.key] = [...(role.permissions || [])]
    }
  } catch (error) {
    ElMessage.error('系统设置加载失败')
  } finally {
    loading.value = false
  }
}

async function refreshMe() {
  const { data } = await api.get('/auth/me')
  setPermissions(data.permissions)
}

async function saveRoles() {
  if (!canManage.value) return
  savingRoles.value = true
  try {
    for (const role of roles.value.filter((item) => item.key !== 'admin')) {
      await api.put(`/settings/roles/${role.key}`, { permissions: selected[role.key] || [] })
    }
    ElMessage.success('权限已保存，后续接口鉴权立即使用新矩阵')
    await load()
    await refreshMe()
  } catch (error) {
    ElMessage.error(error?.response?.data?.message || '权限保存失败')
  } finally {
    savingRoles.value = false
  }
}

async function resetDefaults() {
  try {
    await ElMessageBox.confirm('恢复为代码内置默认矩阵？这会覆盖当前数据库中所有角色权限。', '恢复默认', {
      type: 'warning',
      confirmButtonText: '恢复默认',
      cancelButtonText: '取消'
    })
  } catch (error) {
    return
  }
  resetting.value = true
  try {
    await api.post('/settings/reset')
    ElMessage.success('已恢复默认权限矩阵')
    await load()
    await refreshMe()
  } catch (error) {
    ElMessage.error('恢复默认失败')
  } finally {
    resetting.value = false
  }
}

async function saveFeatures() {
  if (!canManage.value) return
  savingFeatures.value = true
  try {
    const { data } = await api.put('/settings/features', {
      jevAssist: features.jevAssist,
      jevAutoRoute: features.jevAutoRoute
    })
    Object.assign(features, data.features || {})
    ElMessage.success('功能开关已保存，后端立即生效')
  } catch (error) {
    ElMessage.error('功能开关保存失败')
  } finally {
    savingFeatures.value = false
  }
}

async function downloadSnapshot() {
  exportingSnapshot.value = true
  try {
    const res = await api.get('/settings/snapshot', { responseType: 'blob' })
    const blob = new Blob([res.data], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `fixed-source-snapshot-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    ElMessage.success('已导出完整业务数据快照')
  } finally {
    exportingSnapshot.value = false
  }
}

async function resetDemo() {
  try {
    await ElMessageBox.confirm(
      '将重置所有模拟监测数据、异常事件、核查任务、仿真记录与自定义法规为初始基准状态，此操作不可撤销。是否继续？',
      '重置演示基准数据',
      { type: 'warning', confirmButtonText: '确认重置', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  resettingDemo.value = true
  try {
    await api.post('/settings/reset-demo')
    ElMessage.success('已重置为初始演示基准数据并落盘')
    await load()
  } finally {
    resettingDemo.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.settings-page { display: flex; flex-direction: column; gap: 14px; }
.page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.eyebrow { font-size: 10px; letter-spacing: 1.2px; color: #7d8da2; }
.page-head h1 { margin: 4px 0 6px; font-size: 24px; color: var(--ink); }
.page-head p { margin: 0; font-size: 11px; color: #6b7f92; line-height: 1.7; }

.settings-tabs { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 4px 16px 16px; }
.pane-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.pane-head b { font-size: 13px; color: var(--ink); }
.pane-head span { display: block; margin-top: 3px; font-size: 10px; color: #8a99ad; }
.pane-actions { display: flex; gap: 8px; }
.pane-actions.right { justify-content: flex-end; margin-top: 12px; }
.pane-note { margin-top: 10px; font-size: 10px; color: #8a99ad; }

.matrix-scroll { overflow: auto; max-height: 60vh; border: 1px solid #eef3f6; border-radius: 9px; }
.matrix { width: 100%; border-collapse: collapse; font-size: 11px; min-width: 820px; }
.matrix thead th {
  position: sticky; top: 0; z-index: 2; background: #f7fafb; color: #5c7286; font-weight: 600;
  padding: 9px 10px; border-bottom: 1px solid #e8eef2; text-align: center; white-space: nowrap;
}
.matrix thead th b { display: block; font-size: 11px; color: var(--ink); }
.matrix thead th span { display: block; margin-top: 2px; font-size: 9px; color: #8a99ad; font-weight: 400; }
.perm-col { text-align: left !important; width: 38%; }
.group-row td { padding: 7px 10px; background: #fbfcfd; color: #168779; font-size: 10px; font-weight: 700; letter-spacing: 0.4px; }
.perm-cell { padding: 8px 10px; border-top: 1px solid #f2f6f8; }
.perm-cell b { display: block; font-size: 11px; color: var(--ink); font-weight: 600; }
.perm-cell code { font-size: 9px; color: #9aa8b7; }
.check-cell { text-align: center; border-top: 1px solid #f2f6f8; border-left: 1px solid #f7fafb; }

.feature-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.feature-card { transition: transform var(--motion-base) var(--ease-out), box-shadow var(--motion-base) var(--ease-out); }
.feature-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-raised); }
.feature-card { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; border: 1px solid var(--line); border-radius: 11px; padding: 14px 16px; background: #fbfdfe; }
.feature-card b { font-size: 13px; color: var(--ink); }
.feature-card p { margin: 5px 0 0; font-size: 10px; line-height: 1.7; color: #7d8da2; }
.storage-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 14px; }
.storage-card { border: 1px solid var(--line); border-radius: 11px; padding: 16px 18px; background: #fbfdfe; }
.storage-title { font-size: 14px; font-weight: 700; color: var(--ink); }
.storage-desc { margin: 6px 0 12px; font-size: 12px; line-height: 1.7; color: var(--muted); }
.storage-kv { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
.storage-kv > div { padding: 9px 11px; border: 1px solid #e7eff1; border-radius: 9px; background: #fff; }
.storage-kv span { display: block; font-size: 10.5px; color: var(--muted); }
.storage-kv b { display: block; margin-top: 3px; font-size: 12px; color: var(--ink); word-break: break-all; }
.storage-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.storage-card ul { margin: 8px 0 0; padding-left: 17px; font-size: 11.5px; line-height: 2; color: #5c7286; }
.storage-card code { padding: 1px 5px; border-radius: 4px; background: #eef5fa; color: #2f5f8a; }
.storage-meta { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e2ecef; font-size: 11px; color: #6b7f92; }

@media (max-width: 900px) {
  .feature-grid, .storage-grid, .storage-kv { grid-template-columns: 1fr; }
}
</style>
