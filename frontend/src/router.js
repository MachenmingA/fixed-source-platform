import { createRouter, createWebHistory } from 'vue-router'
import api from './api'
import { auth, can, clearAuth, setPermissions } from './store'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: () => import('./views/Login.vue'),
    meta: { public: true }
  },
  {
    path: '/',
    component: () => import('./layout/AppLayout.vue'),
    redirect: '/workbench',
    children: [
      { path: 'workbench', name: 'workbench', component: () => import('./views/Workbench.vue'), meta: { permission: 'workbench:view' } },
      { path: 'settings', name: 'settings', component: () => import('./views/Settings.vue'), meta: { permission: 'permission:view' } },
      { path: 'permissions', redirect: '/settings' },
      { path: 'dashboard', name: 'dashboard', component: () => import('./views/Dashboard.vue'), meta: { permission: 'dashboard:view' } },
      { path: 'cockpit', name: 'cockpit', component: () => import('./views/Cockpit.vue'), meta: { permission: 'cockpit:view' } },
      { path: 'enterprises', name: 'enterprises', component: () => import('./views/Enterprises.vue'), meta: { permission: 'enterprise:view' } },
      { path: 'enterprises/:id', name: 'enterprise-profile', component: () => import('./views/EnterpriseProfile.vue'), meta: { permission: 'enterprise:view' } },
      { path: 'events', name: 'events', component: () => import('./views/Events.vue'), meta: { permission: 'event:view' } },
      { path: 'events/:id', name: 'event-detail', component: () => import('./views/EventDetail.vue'), meta: { permission: 'event:view' } },
      { path: 'tasks', name: 'tasks', component: () => import('./views/Tasks.vue'), meta: { permission: 'task:view' } },
      { path: 'collect', name: 'collect', component: () => import('./views/Collect.vue'), meta: { permission: 'collect:view' } },
      { path: 'monitoring', name: 'monitoring', component: () => import('./views/Monitoring.vue'), meta: { permission: 'monitoring:view' } },
      { path: 'data-quality', name: 'data-quality', component: () => import('./views/DataQuality.vue'), meta: { permission: 'quality:view' } },
      { path: 'rules', name: 'rules', component: () => import('./views/Rules.vue'), meta: { permission: 'rule:view' } },
      { path: 'regulations', name: 'regulations', component: () => import('./views/Regulations.vue'), meta: { permission: 'rule:view' } },
      { path: 'simulator', name: 'simulator', component: () => import('./views/Simulator.vue'), meta: { permission: 'testdata:view' } },
      { path: 'backtest', name: 'backtest', component: () => import('./views/Backtest.vue'), meta: { permission: 'backtest:view' } },
      { path: 'jev-evaluation', name: 'jev-evaluation', component: () => import('./views/JevEvaluation.vue'), meta: { permission: 'jev:evaluate' } },
      { path: 'test-data', name: 'test-data', component: () => import('./views/TestData.vue'), meta: { permission: 'testdata:view' } },
      { path: 'integration', name: 'integration', component: () => import('./views/Integration.vue'), meta: { permission: 'integration:view' } },
      { path: 'data-hub', name: 'data-hub', component: () => import('./views/DataHub.vue'), meta: { permission: 'datahub:view' } },
      { path: 'reports', name: 'reports', component: () => import('./views/Reports.vue'), meta: { permission: 'report:view' } },
      { path: 'audit', name: 'audit', component: () => import('./views/AuditLogs.vue'), meta: { permission: 'permission:view' } }
    ]
  },
  { path: '/reports/:id', name: 'report-view', component: () => import('./views/ReportView.vue'), meta: { permission: 'report:view' } },
  { path: '/m', redirect: '/m/tasks' },
  { path: '/m/tasks', name: 'mobile-tasks', component: () => import('./views/mobile/MobileTasks.vue'), meta: { permission: 'mobile:task' } },
  { path: '/m/tasks/:taskNo', name: 'mobile-task-detail', component: () => import('./views/mobile/MobileTaskDetail.vue'), meta: { permission: 'mobile:task' } },
  { path: '/:pathMatch(.*)*', redirect: '/workbench' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.beforeEach(async (to) => {
  if (to.meta.public) return true
  if (!auth.token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (!auth.permissionsLoaded) {
    try {
      const { data } = await api.get('/auth/me')
      setPermissions(data.permissions)
    } catch (error) {
      clearAuth()
      return { path: '/login', query: { redirect: to.fullPath } }
    }
  }
  if (to.meta.permission && !can(to.meta.permission)) {
    // 未授权页面不渲染、不展示 403 提示；优先回到当前角色可进入的第一个页面。
    const fallbacks = [
      { permission: 'workbench:view', path: '/workbench' },
      { permission: 'dashboard:view', path: '/dashboard' },
      { permission: 'event:view', path: '/events' },
      { permission: 'task:view', path: '/tasks' },
      { permission: 'permission:view', path: '/settings' },
      { permission: 'mobile:task', path: '/m/tasks' }
    ]
    const fallback = fallbacks.find((item) => can(item.permission))
    if (fallback && to.path !== fallback.path) {
      return { path: fallback.path, replace: true }
    }
    clearAuth()
    return { path: '/login' }
  }
  return true
})

export default router
