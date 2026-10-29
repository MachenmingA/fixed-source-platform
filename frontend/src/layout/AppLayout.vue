<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed, 'map-home': route.path === '/dashboard' }">
    <div :key="route.fullPath" class="route-progress" aria-hidden="true"></div>
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">净</div>
        <div class="brand-copy">
          <div class="brand-name">净源智研</div>
          <div class="brand-sub">FIXED SOURCE INTELLIGENCE</div>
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
        <section v-for="group in visibleGroups" :key="group.label" class="nav-group">
          <div class="nav-caption">{{ group.label }}</div>
          <nav class="nav-list">
            <el-tooltip
              v-for="item in group.items"
              :key="item.path"
              :content="item.desc"
              placement="right"
              :show-after="350"
              popper-class="help-tip-popper"
            >
              <router-link
                :to="item.path"
                class="nav-item"
                :class="{ active: route.path === item.path || (item.path !== '/dashboard' && route.path.startsWith(item.path)) }"
              >
                <el-icon><component :is="item.icon" /></el-icon>
                <span>{{ item.label }}</span>
                <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
              </router-link>
            </el-tooltip>
          </nav>
        </section>
      </div>

      <div class="sidebar-note">
        <div class="note-title"><span class="pulse"></span> DEMO ENV</div>
        <div class="note-text">模拟数据 · 独立原型<br />不接入真实企业生产数据</div>
        <div class="note-foot">演示环境</div>
      </div>
    </aside>

    <section class="workspace">
      <header class="topbar">
        <div class="topbar-left">
          <div class="crumb">{{ currentTitle }}</div>
          <div class="top-sub">固定污染源企业画像与 AI 辅助研判系统</div>
        </div>
        <div class="topbar-right">
          <div class="today">{{ todayText }}</div>
          <el-tooltip content="术语速查：指标和状态看不明白就点这里" placement="bottom">
            <el-button class="icon-btn" circle @click="glossaryOpen = true">
              <el-icon><QuestionFilled /></el-icon>
            </el-button>
          </el-tooltip>
          <el-tooltip v-if="can('mobile:task')" content="打开移动核查端" placement="bottom">
            <el-button class="icon-btn" circle @click="openMobile">
              <el-icon><Iphone /></el-icon>
            </el-button>
          </el-tooltip>
          <el-dropdown trigger="click" @command="onCommand">
            <div class="user-chip">
              <div class="avatar">{{ auth.user?.name?.slice(0, 1) || 'U' }}</div>
              <div class="user-meta">
                <b>{{ auth.user?.name || '未登录' }}</b>
                <span>{{ auth.user?.roleLabel || '—' }}</span>
              </div>
              <el-icon class="arrow"><ArrowDown /></el-icon>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="can('mobile:task')" command="mobile">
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
          <transition name="page-shift" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </section>

    <el-drawer v-model="glossaryOpen" title="术语速查" size="420px" class="glossary-drawer">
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
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowDown, ArrowLeft, ArrowRight, Download, Iphone, QuestionFilled, Search, SwitchButton } from '@element-plus/icons-vue'
import { auth, can, clearAuth } from '../store'
import { glossaryGroups } from '../utils/glossary'
import { menuGroups } from '../utils/menus'

const route = useRoute()
const router = useRouter()
const sidebarCollapsed = ref(false)
const glossaryOpen = ref(false)
const glossaryKeyword = ref('')

const visibleGroups = computed(() =>
  menuGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.perm && can(item.perm)) }))
    .filter((group) => group.items.length)
)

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
  '/forbidden': '无权限',
  '/dashboard': '监管大屏',
  '/cockpit': '区域态势',
  '/enterprises': '企业画像',
  '/events': '事件工作台',
  '/tasks': '核查任务',
  '/collect': '采集批次',
  '/monitoring': '监测数据分析',
  '/data-quality': '数据质量',
  '/rules': '规则配置',
  '/backtest': '规则回测',
  '/jev-evaluation': 'JEV 评估',
  '/test-data': '测试数据',
  '/integration': '集成对账',
  '/data-hub': '国家数据共享平台',
  '/reports': '核查报告'
}

const currentTitle = computed(() => {
  if (route.path.startsWith('/enterprises/')) return '企业画像详情'
  if (route.path.startsWith('/events/')) return '事件详情 · 一案一档'
  return titles[route.path] || '监管工作台'
})

const todayText = computed(() => {
  const now = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()]
  return `${now.getFullYear()} / ${String(now.getMonth() + 1).padStart(2, '0')} / ${String(now.getDate()).padStart(2, '0')} 周${week}`
})

function openMobile() {
  window.open('/m/tasks', '_blank')
}

function onCommand(command) {
  if (command === 'logout') {
    clearAuth()
    router.push('/login')
  } else if (command === 'mobile') {
    openMobile()
  } else if (command === 'android') {
    window.open('/downloads/fixed-source-mobile-debug.apk', '_blank')
  }
}
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
}

.sidebar {
  width: 232px;
  min-width: 232px;
  min-height: 100vh;
  padding: 20px 12px 16px;
  color: var(--ink-2);
  background: #fff;
  border-right: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  transition: width 0.2s ease, min-width 0.2s ease, padding 0.2s ease;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 5px;
  margin-bottom: 18px;
}

.brand-copy {
  min-width: 0;
  flex: 1;
}

.brand-mark {
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  border-radius: 10px;
  background: var(--teal);
  color: #fff;
  font-size: 19px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(22, 135, 121, 0.18);
}

.brand-name {
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.3px;
}

.brand-sub {
  margin-top: 3px;
  font-size: 8px;
  letter-spacing: 0.7px;
  color: var(--muted-2);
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
}

.sidebar-toggle:hover {
  border-color: var(--line);
  background: #f4f7f7;
  color: var(--teal-dark);
}

.nav-groups {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
  min-height: 0;
}
.nav-groups::-webkit-scrollbar { width: 0; }

.nav-group {
  min-width: 0;
}

.nav-caption {
  margin: 7px 10px 5px;
  color: var(--muted-2);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2px;
}

.nav-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-list::-webkit-scrollbar { width: 0; }

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: #52676f;
  font-size: 12px;
  transition: color 0.16s ease, background 0.16s ease, border-color 0.16s ease;
  position: relative;
}

.nav-item .el-icon {
  color: #788b91;
  font-size: 16px;
}

.nav-item:hover {
  background: #f4f7f7;
  color: var(--ink);
}

.nav-item:hover .el-icon {
  color: var(--teal-dark);
}

.nav-item.active {
  color: var(--teal-dark);
  background: var(--teal-soft);
  border-color: #d7eae7;
  font-weight: 600;
}

.nav-item.active .el-icon {
  color: var(--teal-dark);
}

.nav-badge {
  margin-left: auto;
  font-size: 10px;
  color: var(--teal-dark);
  background: #d7eae7;
  border-radius: 999px;
  padding: 2px 7px;
}

.sidebar-note {
  margin-top: auto;
  border: 1px solid var(--line);
  background: #f8fafa;
  border-radius: 9px;
  padding: 12px;
}

.note-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 10px;
  letter-spacing: 1.2px;
  color: var(--teal-dark);
  font-weight: 600;
}

.pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #32916e;
  box-shadow: 0 0 0 3px #e1efe8;
}

.note-text {
  margin-top: 9px;
  font-size: 11px;
  line-height: 1.7;
  color: var(--muted);
}

.note-foot {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
  color: var(--muted-2);
  font-size: 10px;
}

.workspace {
  flex: 1;
  min-width: 0;
}

.topbar {
  min-height: 68px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  background: rgba(255, 255, 255, 0.97);
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  z-index: 20;
}

.topbar::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: var(--line-soft);
}

.crumb {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 650;
  color: var(--ink);
}

.crumb::before {
  content: "";
  width: 4px;
  height: 15px;
  border-radius: 3px;
  background: var(--teal);
}

.top-sub {
  margin-top: 4px;
  font-size: 11px;
  color: var(--muted-2);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.today {
  font-size: 12px;
  color: var(--muted);
  padding-right: 4px;
}

.icon-btn {
  border: 1px solid var(--line);
  color: var(--muted);
  background: #fff;
  box-shadow: none;
}

.icon-btn:hover {
  border-color: #b5d5d1;
  color: var(--teal-dark);
  background: #f4f8f7;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 5px 9px 5px 5px;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.user-chip:hover {
  background: #f4f7f7;
  border-color: var(--line);
}

.avatar {
  width: 33px;
  height: 33px;
  border-radius: 10px;
  background: var(--navy);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
}

.user-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.user-meta b {
  font-size: 12px;
  font-weight: 700;
}

.user-meta span {
  font-size: 10px;
  color: var(--muted);
}

.arrow {
  font-size: 12px;
  color: var(--muted);
}

.content {
  padding: 22px 24px 36px;
  max-width: 1720px;
  margin: 0 auto;
  width: 100%;
}
.content.screen-content { padding: 0; max-width: none; }

.app-shell.map-home { height: 100vh; overflow: hidden; }
.app-shell.map-home .sidebar,
.app-shell.map-home .topbar { display: none; }
.app-shell.map-home .workspace { height: 100vh; overflow: hidden; }
.app-shell.map-home .content { height: 100vh; padding: 0; max-width: none; overflow: hidden; }


.sidebar-collapsed .sidebar {
  width: 68px;
  min-width: 68px;
  padding: 18px 8px 12px;
}

.sidebar-collapsed .brand {
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  padding: 0;
}

.sidebar-collapsed .brand-copy,
.sidebar-collapsed .nav-caption,
.sidebar-collapsed .nav-item span,
.sidebar-collapsed .sidebar-note {
  display: none;
}

.sidebar-collapsed .sidebar-toggle {
  width: 36px;
  height: 30px;
}

.sidebar-collapsed .nav-groups {
  gap: 6px;
}

.sidebar-collapsed .nav-list {
  gap: 4px;
}

.sidebar-collapsed .nav-item {
  width: 48px;
  min-height: 44px;
  justify-content: center;
  margin: 0 auto;
  padding: 8px;
}

.sidebar-collapsed .nav-item .el-icon {
  font-size: 18px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.route-progress {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 2px;
  z-index: 9999;
  pointer-events: none;
  transform-origin: 0 50%;
  background: linear-gradient(90deg, #168779, #2fe3c8 55%, #60a5fa);
  box-shadow: 0 0 12px rgba(47, 227, 200, 0.55);
  animation: route-progress 0.75s var(--ease-out) forwards;
}
@keyframes route-progress {
  0% { transform: scaleX(0); opacity: 1; }
  65% { transform: scaleX(0.82); opacity: 1; }
  100% { transform: scaleX(1); opacity: 0; }
}

.page-shift-enter-active {
  transition: opacity 0.34s var(--ease-out), transform 0.34s var(--ease-out);
}
.page-shift-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.page-shift-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.995);
}
.page-shift-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
.nav-item { transition: background var(--motion-fast) ease, color var(--motion-fast) ease, transform var(--motion-fast) var(--ease-out); }
.nav-item:hover { transform: translateX(2px); }
.nav-item.active { box-shadow: inset 2px 0 0 var(--teal); }

@media (max-height: 820px) {
  .sidebar-note { display: none; }
  .nav-groups {
    scrollbar-width: thin;
    scrollbar-color: #d7e3df transparent;
  }
  .nav-groups::-webkit-scrollbar { width: 4px; }
  .nav-groups::-webkit-scrollbar-thumb { background: #d7e3df; border-radius: 2px; }
  .nav-groups::-webkit-scrollbar-track { background: transparent; }
  .nav-item { min-height: 36px; }
  .nav-caption { margin: 5px 10px 4px; }
}

@media (max-width: 1100px) {
  .sidebar { width: 212px; min-width: 212px; }
  .today { display: none; }
  .content { padding: 20px 18px 30px; }
  .topbar { padding: 0 18px; }
}

@media (max-width: 820px) {
  .sidebar { display: none; }
  .topbar { padding: 0 16px; }
  .top-sub { display: none; }
  .content { padding: 18px 14px 28px; }
  .user-meta { display: none; }
}
</style>

<style>
.glossary-drawer .el-drawer__body {
  padding: 14px 18px 28px;
  background: #f8fafb;
}
.glossary-search { position: sticky; top: 0; z-index: 2; padding-bottom: 10px; background: #f8fafb; }
.glossary-group { margin-top: 14px; background: #fff; border: 1px solid var(--line, #e8eef2); border-radius: 10px; padding: 12px 14px; }
.glossary-group-title { font-size: 12px; font-weight: 700; color: var(--teal, #168779); letter-spacing: 0.4px; }
.glossary-item { padding: 9px 0; border-top: 1px dashed #eef3f6; }
.glossary-item:first-of-type { border-top: none; }
.glossary-item b { display: block; font-size: 12px; color: var(--ink, #1f2d3d); }
.glossary-item p { margin: 4px 0 0; font-size: 11px; line-height: 1.75; color: #5c7286; }
</style>
