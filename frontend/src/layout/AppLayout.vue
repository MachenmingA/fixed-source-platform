<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed, 'map-home': route.path === '/dashboard' }">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark" @click="router.push('/workbench')">净</div>
        <div class="brand-copy" @click="router.push('/workbench')">
          <div class="brand-name">净源智研</div>
          <div class="brand-sub">固定污染源智能监管</div>
        </div>
        <button
          class="sidebar-toggle"
          type="button"
          :aria-label="sidebarCollapsed ? '展开导航' : '收起导航'"
          :title="sidebarCollapsed ? '展开导航' : '收起导航'"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <el-icon><component :is="sidebarCollapsed ? ArrowRight : ArrowLeft" /></el-icon>
        </button>
      </div>

      <div class="nav-groups">
        <section v-for="group in visibleGroups" :key="group.key" class="nav-group">
          <button
            v-if="group.collapsible && !sidebarCollapsed"
            type="button"
            class="nav-caption nav-caption-btn"
            :aria-expanded="systemGroupOpen"
            @click="systemGroupOpen = !systemGroupOpen"
          >
            <span>{{ group.label }}</span>
            <span class="nav-caption-meta">
              <span v-if="!systemGroupOpen && systemBadgeSum > 0" class="nav-group-count">{{ systemBadgeSum }}</span>
              <el-icon class="chevron" :class="{ open: systemGroupOpen }"><ArrowRight /></el-icon>
            </span>
          </button>
          <div v-else-if="!sidebarCollapsed" class="nav-caption">{{ group.label }}</div>

          <nav v-show="!group.collapsible || sidebarCollapsed || systemGroupOpen" class="nav-list">
            <el-tooltip
              v-for="item in group.items"
              :key="item.path"
              :content="sidebarCollapsed ? `${item.label} · ${item.desc}` : item.desc"
              placement="right"
              :show-after="sidebarCollapsed ? 120 : 480"
              popper-class="help-tip-popper"
            >
              <router-link
                :to="item.path"
                class="nav-item"
                :class="{ active: isNavActive(item.path) }"
              >
                <el-icon class="nav-icon"><component :is="item.icon" /></el-icon>
                <span class="nav-label">{{ item.label }}</span>
                <span
                  v-if="!sidebarCollapsed && badgeFor(item.path) > 0"
                  class="nav-badge"
                  :class="{ alert: item.path === '/tasks' || item.path === '/events' }"
                >
                  {{ badgeFor(item.path) > 99 ? '99+' : badgeFor(item.path) }}
                </span>
              </router-link>
            </el-tooltip>
          </nav>
        </section>
      </div>

      <div v-if="!sidebarCollapsed" class="sidebar-foot">
        <router-link v-if="can('permission:view')" to="/settings" class="foot-link">
          <el-icon><Tools /></el-icon>
          <span>系统与存储设置</span>
        </router-link>
        <div v-else class="foot-static">固定污染源监管工作台</div>
      </div>
    </aside>

    <section class="workspace">
      <header class="topbar">
        <div class="topbar-left">
          <button v-if="backTarget" type="button" class="back-btn" @click="router.push(backTarget.path)">
            <el-icon><ArrowLeft /></el-icon>
            <span>{{ backTarget.label }}</span>
          </button>
          <div class="crumb-row">
            <span class="crumb-root">净源智研</span>
            <span class="crumb-sep">/</span>
            <span class="crumb-current">{{ currentTitle }}</span>
          </div>
        </div>

        <div class="topbar-right">
          <button
            type="button"
            class="quick-search-trigger"
            title="全局搜索企业、事件、任务、规则与法规 (Ctrl+K)"
            @click="openPalette"
          >
            <el-icon><Search /></el-icon>
            <span>搜索企业、事件、任务、法规…</span>
            <kbd>Ctrl K</kbd>
          </button>

          <el-tooltip content="术语与指标速查" placement="bottom">
            <button type="button" class="top-icon-btn" aria-label="术语速查" @click="glossaryOpen = true">
              <el-icon><QuestionFilled /></el-icon>
            </button>
          </el-tooltip>

          <el-tooltip v-if="can('mobile:task')" content="移动 H5 现场核查端" placement="bottom">
            <button type="button" class="top-icon-btn" aria-label="移动核查端" @click="openMobile">
              <el-icon><Iphone /></el-icon>
            </button>
          </el-tooltip>

          <el-dropdown trigger="click" @command="onCommand">
            <button type="button" class="user-chip" :disabled="switchingRole">
              <span class="avatar">{{ auth.user?.name?.slice(0, 1) || 'U' }}</span>
              <span class="user-meta">
                <b>{{ auth.user?.name || '未登录' }}</b>
                <span>{{ auth.user?.roleLabel || auth.user?.role || '' }}</span>
              </span>
              <el-icon class="arrow"><ArrowDown /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu class="user-dropdown">
                <div class="dropdown-section-label">一键切换演示角色</div>
                <el-dropdown-item
                  v-for="role in demoRoles"
                  :key="role.username"
                  :command="`role:${role.username}`"
                  :class="{ 'is-current-role': auth.user?.username === role.username }"
                >
                  <div class="role-switch-item">
                    <span class="role-switch-name">{{ role.label }}</span>
                    <span class="role-switch-hint">{{ auth.user?.username === role.username ? '当前' : role.short }}</span>
                  </div>
                </el-dropdown-item>
                <el-dropdown-item v-if="can('mobile:task')" command="mobile" divided>
                  <el-icon><Iphone /></el-icon> 进入移动 H5 核查端
                </el-dropdown-item>
                <el-dropdown-item command="android">
                  <el-icon><Download /></el-icon> 下载 Android 现场端 APK
                </el-dropdown-item>
                <el-dropdown-item command="logout" divided>
                  <el-icon><SwitchButton /></el-icon> 退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="content" :class="{ 'screen-content': route.path === '/dashboard' }">
        <router-view v-slot="{ Component }">
          <component :is="Component" :key="`${route.fullPath}:${roleEpoch}`" />
        </router-view>
      </main>
    </section>

    <el-dialog
      v-model="paletteOpen"
      :show-close="false"
      width="620px"
      class="cmd-dialog"
      align-center
      @opened="focusPaletteInput"
    >
      <div class="cmd-input-row">
        <el-icon class="cmd-icon"><Search /></el-icon>
        <input
          ref="paletteInputRef"
          v-model="paletteQuery"
          type="text"
          class="cmd-input"
          placeholder="搜索企业名称、事件编号、任务号、规则、法规条款或页面…"
          @keydown="onPaletteKeydown"
        />
        <span v-if="paletteLoading" class="cmd-loading">检索中…</span>
        <kbd class="cmd-esc" @click="paletteOpen = false">ESC</kbd>
      </div>
      <div class="cmd-body">
        <template v-if="paletteFlatItems.length">
          <div v-for="section in paletteSections" :key="section.label" class="cmd-section">
            <div class="cmd-section-title">{{ section.label }}</div>
            <button
              v-for="entry in section.items"
              :key="entry.uid"
              type="button"
              class="cmd-item"
              :class="{ active: entry.flatIndex === paletteActive }"
              @mouseenter="paletteActive = entry.flatIndex"
              @click="selectPaletteItem(entry)"
            >
              <div class="cmd-item-main">
                <b>{{ entry.title }}</b>
                <span>{{ entry.subtitle }}</span>
              </div>
              <span class="cmd-item-tag">{{ entry.tag }}</span>
            </button>
          </div>
        </template>
        <div v-else class="cmd-empty">
          {{ paletteQuery.trim() ? '没有找到匹配的页面、企业、事件或法规' : '输入关键词开始全局检索，或直接点击常用页面' }}
        </div>
      </div>
      <div class="cmd-footer">
        <span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span>
        <span><kbd>Enter</kbd> 打开</span>
        <span><kbd>Ctrl</kbd>+<kbd>K</kbd> 随时唤起</span>
      </div>
    </el-dialog>

    <el-drawer v-model="glossaryOpen" title="术语与指标速查" size="420px" class="glossary-drawer">
      <div class="glossary-search">
        <el-input v-model="glossaryKeyword" placeholder="搜索术语或说明" clearable :prefix-icon="Search" />
      </div>
      <div v-for="group in filteredGlossary" :key="group.label" class="glossary-group">
        <div class="glossary-group-title">{{ group.label }}</div>
        <div v-for="item in group.terms" :key="item.term" class="glossary-item">
          <b>{{ item.term }}</b>
          <p>{{ item.desc }}</p>
        </div>
      </div>
      <el-empty v-if="!filteredGlossary.length" description="没有匹配的术语" />
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowDown, ArrowLeft, ArrowRight, Download, Iphone, QuestionFilled, Search, SwitchButton, Tools } from '@element-plus/icons-vue'
import api from '../api'
import { auth, can, clearAuth, setAuth } from '../store'
import { glossaryGroups } from '../utils/glossary'
import { menuGroups } from '../utils/menus'

const route = useRoute()
const router = useRouter()
const sidebarCollapsed = ref(false)
const systemGroupOpen = ref(false)
const glossaryOpen = ref(false)
const glossaryKeyword = ref('')
const switchingRole = ref(false)
const roleEpoch = ref(0)

const demoRoles = [
  { username: 'admin', label: '系统管理员', short: '全部权限' },
  { username: 'reviewer', label: '审核人员', short: '确认派单' },
  { username: 'analyst', label: '监测分析人员', short: '研判画像' },
  { username: 'inspector', label: '现场核查人员', short: '核查反馈' },
  { username: 'datahub', label: '数据共享专员', short: '共享对账' }
]

// Live navigation badges
const badges = reactive({
  pendingEvents: 0,
  p1Events: 0,
  overdueTasks: 0,
  openQuality: 0,
  failedOutbox: 0,
  lastSavedAt: ''
})

async function fetchBadges() {
  if (!auth.token) return
  try {
    const { data } = await api.get('/nav/badges')
    Object.assign(badges, data || {})
  } catch {
    // non-blocking
  }
}

function badgeFor(path) {
  if (path === '/events') return badges.pendingEvents || 0
  if (path === '/tasks') return badges.overdueTasks || 0
  if (path === '/data-quality') return badges.openQuality || 0
  if (path === '/integration') return badges.failedOutbox || 0
  return 0
}

const systemBadgeSum = computed(() => (badges.failedOutbox || 0))

const visibleGroups = computed(() =>
  menuGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.perm && can(item.perm)) }))
    .filter((group) => group.items.length)
)

function isNavActive(path) {
  return route.path === path || (path !== '/dashboard' && route.path.startsWith(`${path}/`))
}

function syncCollapsibleGroup() {
  const sysGroup = menuGroups.find((g) => g.collapsible)
  if (sysGroup && sysGroup.items.some((i) => isNavActive(i.path))) {
    systemGroupOpen.value = true
  }
}

const backTarget = computed(() => {
  if (route.path.startsWith('/enterprises/')) return { path: '/enterprises', label: '企业画像' }
  if (route.path.startsWith('/events/')) return { path: '/events', label: '事件工作台' }
  return null
})

// Command Palette (Ctrl/Cmd + K)
const paletteOpen = ref(false)
const paletteQuery = ref('')
const paletteLoading = ref(false)
const paletteActive = ref(0)
const paletteInputRef = ref(null)
const remoteResults = reactive({
  enterprises: [],
  events: [],
  tasks: [],
  rules: [],
  regulations: []
})
let searchTimer = null

const matchedPages = computed(() => {
  const kw = paletteQuery.value.trim().toLowerCase()
  const list = []
  for (const g of visibleGroups.value) {
    for (const item of g.items) {
      if (!kw || `${item.label} ${item.desc} ${item.path} ${g.label}`.toLowerCase().includes(kw)) {
        list.push({
          uid: `page:${item.path}`,
          title: item.label,
          subtitle: item.desc,
          path: item.path,
          tag: g.label
        })
      }
    }
  }
  return list.slice(0, kw ? 6 : 8)
})

const paletteSections = computed(() => {
  const sections = []
  let idx = 0
  const pushSection = (label, items, tag) => {
    if (!items?.length) return
    sections.push({
      label,
      items: items.map((item) => ({
        ...item,
        uid: item.uid || `${label}:${item.id || item.path}`,
        tag: item.tag || tag,
        flatIndex: idx++
      }))
    })
  }
  if (paletteQuery.value.trim()) {
    pushSection('企业档案', remoteResults.enterprises, '企业')
    pushSection('异常事件', remoteResults.events, '事件')
    pushSection('核查任务', remoteResults.tasks, '任务')
    pushSection('法规与排放标准', remoteResults.regulations, '法规')
    pushSection('研判规则', remoteResults.rules, '规则')
    pushSection('功能页面', matchedPages.value)
  } else {
    pushSection('常用页面', matchedPages.value)
  }
  return sections
})

const paletteFlatItems = computed(() => paletteSections.value.flatMap((s) => s.items))

watch(paletteQuery, (val) => {
  paletteActive.value = 0
  if (searchTimer) clearTimeout(searchTimer)
  const kw = val.trim()
  if (!kw) {
    Object.assign(remoteResults, { enterprises: [], events: [], tasks: [], rules: [], regulations: [] })
    paletteLoading.value = false
    return
  }
  paletteLoading.value = true
  searchTimer = setTimeout(async () => {
    try {
      const { data } = await api.get('/search', { params: { q: kw } })
      Object.assign(remoteResults, {
        enterprises: data.enterprises || [],
        events: data.events || [],
        tasks: data.tasks || [],
        rules: data.rules || [],
        regulations: data.regulations || []
      })
    } catch {
      Object.assign(remoteResults, { enterprises: [], events: [], tasks: [], rules: [], regulations: [] })
    } finally {
      paletteLoading.value = false
    }
  }, 180)
})

function openPalette() {
  paletteOpen.value = true
  paletteActive.value = 0
}

function focusPaletteInput() {
  nextTick(() => {
    paletteInputRef.value?.focus()
    paletteInputRef.value?.select()
  })
}

function selectPaletteItem(entry) {
  if (!entry?.path) return
  paletteOpen.value = false
  router.push(entry.path)
}

function onPaletteKeydown(e) {
  const total = paletteFlatItems.value.length
  if (e.key === 'Escape') {
    paletteOpen.value = false
  } else if (e.key === 'ArrowDown' && total) {
    e.preventDefault()
    paletteActive.value = (paletteActive.value + 1) % total
  } else if (e.key === 'ArrowUp' && total) {
    e.preventDefault()
    paletteActive.value = (paletteActive.value - 1 + total) % total
  } else if (e.key === 'Enter' && total) {
    e.preventDefault()
    selectPaletteItem(paletteFlatItems.value[paletteActive.value])
  }
}

function onGlobalKeydown(e) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (paletteOpen.value) {
      paletteOpen.value = false
    } else {
      openPalette()
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  syncCollapsibleGroup()
  fetchBadges()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  if (searchTimer) clearTimeout(searchTimer)
})

watch(() => route.fullPath, () => {
  syncCollapsibleGroup()
  fetchBadges()
})

const filteredGlossary = computed(() => {
  const keyword = glossaryKeyword.value.trim().toLowerCase()
  if (!keyword) return glossaryGroups
  return glossaryGroups
    .map((group) => ({
      ...group,
      terms: group.terms.filter((item) => `${item.term}${item.desc}`.toLowerCase().includes(keyword))
    }))
    .filter((group) => group.terms.length)
})

const titles = {
  '/workbench': '今日工作台',
  '/settings': '系统设置',
  '/audit': '合规审计日志',
  '/forbidden': '无权限',
  '/dashboard': '监管大屏',
  '/cockpit': '区域态势',
  '/enterprises': '企业画像',
  '/events': '事件工作台',
  '/tasks': '核查任务',
  '/collect': '采集批次',
  '/monitoring': '监测数据',
  '/data-quality': '数据质量',
  '/rules': '规则配置',
  '/regulations': '法规标准库',
  '/simulator': '异常仿真推演',
  '/backtest': '规则回测',
  '/jev-evaluation': 'JEV 评估',
  '/test-data': '测试数据',
  '/integration': '集成对账',
  '/data-hub': '数据共享',
  '/reports': '核查报告'
}

const currentTitle = computed(() => {
  if (route.path.startsWith('/enterprises/')) return '企业画像详情'
  if (route.path.startsWith('/events/')) return '事件一案一档'
  return titles[route.path] || '工作台'
})

function openMobile() {
  router.push('/m/tasks')
}

function downloadApk() {
  const link = document.createElement('a')
  link.href = '/downloads/fixed-source-mobile-debug.apk'
  link.download = 'fixed-source-mobile-debug.apk'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

async function switchRole(username) {
  if (!username || auth.user?.username === username || switchingRole.value) return
  switchingRole.value = true
  try {
    const { data } = await api.post('/auth/login', { username, password: '123456' })
    setAuth(data)
    await fetchBadges()
    ElMessage.success(`已切换为：${data.roleLabel || data.name}`)
    const requiredPerm = route.meta?.permission
    if (requiredPerm && !can(requiredPerm)) {
      router.replace('/workbench')
    } else {
      roleEpoch.value += 1
    }
  } catch {
    ElMessage.error('切换角色失败')
  } finally {
    switchingRole.value = false
  }
}

function onCommand(command) {
  if (typeof command === 'string' && command.startsWith('role:')) {
    switchRole(command.slice(5))
  } else if (command === 'logout') {
    clearAuth()
    router.push('/login')
  } else if (command === 'mobile') {
    openMobile()
  } else if (command === 'android') {
    downloadApk()
  }
}
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  background: var(--bg);
}

.sidebar {
  width: 232px;
  min-width: 232px;
  height: 100vh;
  position: sticky;
  top: 0;
  padding: 14px 10px 12px;
  background: #ffffff;
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  transition: width 0.18s ease, min-width 0.18s ease, padding 0.18s ease;
  z-index: 25;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 2px 6px 12px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--line-soft);
}

.brand-mark {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: 8px;
  background: var(--teal);
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.brand-copy {
  min-width: 0;
  flex: 1;
  cursor: pointer;
}

.brand-name {
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.brand-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sidebar-toggle {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.sidebar-toggle:hover {
  background: #f1f5f9;
  color: var(--ink);
}

.nav-groups {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  min-height: 0;
  padding-top: 6px;
}

.nav-groups::-webkit-scrollbar { width: 4px; }
.nav-groups::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 2px; }

.nav-group { min-width: 0; }

.nav-caption {
  padding: 0 10px 6px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
}

.nav-caption-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 6px;
  padding: 5px 10px;
  margin-bottom: 2px;
  transition: background 0.14s ease, color 0.14s ease;
}

.nav-caption-btn:hover {
  background: #f8fafc;
  color: var(--ink);
}

.nav-caption-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.nav-group-count {
  font-size: 12px;
  font-weight: 600;
  color: #b91c1c;
  background: #fef2f2;
  padding: 0 6px;
  border-radius: 5px;
  font-variant-numeric: tabular-nums;
}

.chevron {
  font-size: 12px;
  transition: transform 0.16s ease;
}

.chevron.open {
  transform: rotate(90deg);
}

.nav-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 7px 10px;
  border-radius: 8px;
  color: var(--ink-2);
  font-size: 13.5px;
  font-weight: 500;
  transition: background 0.14s ease, color 0.14s ease;
}

.nav-icon {
  color: #64748b;
  font-size: 16px;
  flex-shrink: 0;
}

.nav-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-item:hover {
  background: #f1f5f9;
  color: var(--ink);
}

.nav-item:hover .nav-icon {
  color: var(--ink);
}

.nav-item.active {
  background: var(--teal-soft);
  color: var(--teal-dark);
  font-weight: 600;
}

.nav-item.active .nav-icon {
  color: var(--teal);
}

.nav-badge {
  margin-left: auto;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--teal-dark);
  background: #ccfbf1;
  border-radius: 6px;
  padding: 0 6px;
  line-height: 1.65;
}

.nav-badge.alert {
  color: #b91c1c;
  background: #fee2e2;
}

.sidebar-foot {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--line-soft);
}

.foot-link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--muted);
  transition: background 0.14s ease, color 0.14s ease;
}

.foot-link:hover {
  background: #f1f5f9;
  color: var(--ink);
}

.foot-static {
  padding: 6px 10px;
  font-size: 12px;
  color: var(--muted);
}

.workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg);
}

.topbar {
  height: 56px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: #ffffff;
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  z-index: 20;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: #ffffff;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.back-btn:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
  color: var(--ink);
}

.crumb-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 14px;
}

.crumb-root {
  color: var(--muted);
  font-weight: 500;
}

.crumb-sep {
  color: #cbd5e1;
}

.crumb-current {
  color: var(--ink);
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.quick-search-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #f8fafc;
  color: var(--muted);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
}

.quick-search-trigger:hover {
  border-color: #cbd5e1;
  background: #ffffff;
  color: var(--ink);
}

.quick-search-trigger kbd {
  margin-left: 10px;
  padding: 1px 6px;
  border: 1px solid #e2e8f0;
  border-radius: 5px;
  background: #ffffff;
  color: var(--muted);
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
  line-height: 1.5;
}

.top-icon-btn {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #ffffff;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.top-icon-btn:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
  color: var(--ink);
}

.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 10px 0 5px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #ffffff;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}

.user-chip:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
}

.avatar {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: #0f172a;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
}

.user-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.15;
}

.user-meta b {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
}

.user-meta span {
  font-size: 12px;
  color: var(--muted);
}

.arrow {
  font-size: 12px;
  color: var(--muted);
}

.content {
  padding: 20px 24px 36px;
  max-width: 1600px;
  margin: 0 auto;
  width: 100%;
}

.content.screen-content {
  padding: 0;
  max-width: none;
}

.app-shell.map-home { height: 100vh; overflow: hidden; }
.app-shell.map-home .sidebar,
.app-shell.map-home .topbar { display: none; }
.app-shell.map-home .workspace { height: 100vh; overflow: hidden; }
.app-shell.map-home .content { height: 100vh; padding: 0; max-width: none; overflow: hidden; }

.sidebar-collapsed .sidebar {
  width: 64px;
  min-width: 64px;
  padding: 14px 8px 12px;
}

.sidebar-collapsed .brand {
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  padding: 0 0 10px;
}

.sidebar-collapsed .brand-copy,
.sidebar-collapsed .nav-label,
.sidebar-collapsed .nav-badge,
.sidebar-collapsed .sidebar-foot {
  display: none;
}

.sidebar-collapsed .nav-item {
  width: 44px;
  height: 40px;
  justify-content: center;
  margin: 0 auto;
  padding: 0;
}

.sidebar-collapsed .nav-icon {
  font-size: 18px;
}

@media (max-width: 1100px) {
  .sidebar { width: 208px; min-width: 208px; }
  .quick-search-trigger span { display: none; }
  .content { padding: 18px 18px 28px; }
  .topbar { padding: 0 18px; }
}

@media (max-width: 820px) {
  .sidebar { display: none; }
  .topbar { padding: 0 14px; }
  .crumb-root, .crumb-sep { display: none; }
  .content { padding: 16px 14px 24px; }
  .user-meta { display: none; }
}
</style>

<style>
.dropdown-section-label {
  padding: 6px 14px 4px;
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
}
.role-switch-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 170px;
  font-size: 13px;
}
.role-switch-hint {
  font-size: 12px;
  color: #64748b;
}
.is-current-role .role-switch-name,
.is-current-role .role-switch-hint {
  color: #0f766e !important;
  font-weight: 600;
}

.cmd-dialog .el-dialog__header { display: none; }
.cmd-dialog .el-dialog__body { padding: 0; }
.cmd-input-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
}
.cmd-icon { font-size: 18px; color: #0f766e; }
.cmd-input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14.5px;
  color: #0f172a;
}
.cmd-loading { font-size: 12px; color: #64748b; }
.cmd-esc {
  cursor: pointer;
  padding: 2px 7px;
  border: 1px solid #e2e8f0;
  border-radius: 5px;
  background: #f8fafc;
  color: #64748b;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
}
.cmd-body {
  max-height: 400px;
  overflow-y: auto;
  padding: 8px 10px 12px;
}
.cmd-section + .cmd-section {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #f1f5f9;
}
.cmd-section-title {
  padding: 4px 10px 6px;
  font-size: 12px;
  font-weight: 600;
  color: #64748b;
}
.cmd-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;
}
.cmd-item.active,
.cmd-item:hover {
  background: #f0fdfa;
}
.cmd-item-main { min-width: 0; flex: 1; }
.cmd-item-main b {
  display: block;
  font-size: 13.5px;
  color: #0f172a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cmd-item-main span {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cmd-item-tag {
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #0f766e;
  background: #f0fdfa;
  padding: 2px 8px;
  border-radius: 6px;
}
.cmd-empty {
  padding: 36px 16px;
  text-align: center;
  color: #64748b;
  font-size: 13px;
}
.cmd-footer {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 10px 16px;
  border-top: 1px solid #f1f5f9;
  background: #f8fafc;
  font-size: 12px;
  color: #64748b;
}
.cmd-footer kbd {
  padding: 1px 5px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #ffffff;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
}
.glossary-drawer .el-drawer__body {
  padding: 14px 18px 28px;
  background: #f8fafc;
}
.glossary-search { position: sticky; top: 0; z-index: 2; padding-bottom: 10px; background: #f8fafc; }
.glossary-group { margin-top: 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
.glossary-group-title { font-size: 13px; font-weight: 700; color: #0f766e; }
.glossary-item { padding: 10px 0; border-top: 1px solid #f1f5f9; }
.glossary-item:first-of-type { border-top: none; }
.glossary-item b { display: block; font-size: 13px; color: #0f172a; }
.glossary-item p { margin: 4px 0 0; font-size: 12.5px; line-height: 1.7; color: #475569; }
</style>
