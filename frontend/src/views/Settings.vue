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
        <div v-reveal v-spotlight class="storage-card">
          <div class="storage-title">权限与设置落库位置</div>
          <ul>
            <li><code>app_role</code>：角色定义（审核人员、分析人员、现场人员、管理员）。</li>
            <li><code>app_permission</code>：权限点及分组，用于设置页展示。</li>
            <li><code>role_permission</code>：角色与权限的实际绑定，后端拦截器每次鉴权读取这里。</li>
            <li><code>app_setting</code>：功能开关与 JEV 阈值。</li>
          </ul>
          <div class="storage-meta">
            当前账号：{{ auth.user?.name }} · {{ auth.user?.roleLabel }} · 当前 {{ mine.length }} 个权限点。
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import api from '../api'
import { auth, can, setPermissions } from '../store'

const tab = ref('rbac')
const loading = ref(true)
const savingRoles = ref(false)
const savingFeatures = ref(false)
const resetting = ref(false)
const roles = ref([])
const permissions = ref([])
const selected = reactive({})
const mine = ref([])
const features = reactive({ jevAssist: true, jevAutoRoute: true })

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
.storage-card { border: 1px solid var(--line); border-radius: 11px; padding: 14px 16px; background: #fbfdfe; }
.storage-title { font-size: 13px; font-weight: 700; color: var(--ink); }
.storage-card ul { margin: 8px 0 0; padding-left: 17px; font-size: 11px; line-height: 2; color: #5c7286; }
.storage-card code { padding: 1px 5px; border-radius: 4px; background: #eef5fa; color: #2f5f8a; }
.storage-meta { margin-top: 8px; font-size: 10px; color: #8a99ad; }

@media (max-width: 900px) {
  .feature-grid { grid-template-columns: 1fr; }
}
</style>
