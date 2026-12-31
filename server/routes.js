import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import multer from 'multer'
import {
  store,
  POLLUTANTS,
  POLLUTANT_MAP,
  PERMISSION_DEFS,
  USERS,
  defaultRolePermissions,
  fmtDate,
  fmtDateTime,
  fmtDateTimeSec,
  addDays,
  round,
  sha256,
  hmacSha256
} from './store.js'

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf'])
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase()
      const safeExt = ALLOWED_EXT.has(ext) ? ext : '.jpg'
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`)
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024 }
})

const OPEN_DATA_KEY = process.env.DATA_HUB_OPEN_KEY || 'national-open-demo-key'

// Method + path pattern -> required permission (mirrors Java PermissionInterceptor.java)
const PERMISSION_RULES = [
  ['GET', /^\/api\/workbench$/, 'workbench:view'],
  ['GET', /^\/api\/dashboard(\/.*)?$/, 'dashboard:view'],
  ['GET', /^\/api\/cockpit(\/.*)?$/, 'cockpit:view'],

  ['GET', /^\/api\/enterprises(\/.*)?$/, 'enterprise:view'],
  ['GET', /^\/api\/risk(\/.*)?$/, 'enterprise:view'],
  ['GET', /^\/api\/monitoring(\/.*)?$/, 'monitoring:view'],
  ['POST', /^\/api\/enterprises(\/.*)?$/, 'enterprise:edit'],
  ['PUT', /^\/api\/enterprises(\/.*)?$/, 'enterprise:edit'],
  ['PUT', /^\/api\/monitor-points(\/.*)?$/, 'enterprise:edit'],

  ['GET', /^\/api\/events(\/.*)?$/, 'event:view'],
  ['POST', /^\/api\/events\/[^/]+\/split$/, 'event:review'],
  ['POST', /^\/api\/events\/merge$/, 'event:review'],
  ['POST', /^\/api\/events\/batch-action$/, 'event:assess'],
  ['POST', /^\/api\/events\/[^/]+\/report$/, 'report:generate'],
  ['GET', /^\/api\/clues(\/.*)?$/, 'event:view'],
  ['POST', /^\/api\/clues\/[^/]+\/confirm$/, 'event:review'],
  ['POST', /^\/api\/clues\/[^/]+\/ai-assessment$/, 'event:assess'],
  ['POST', /^\/api\/clues\/manual$/, 'event:assess'],

  ['GET', /^\/api\/inspection-tasks(\/.*)?$/, 'task:view'],
  ['POST', /^\/api\/inspection-tasks$/, 'task:manage'],
  ['POST', /^\/api\/inspection-tasks\/batch-urge$/, 'task:manage'],
  ['POST', /^\/api\/inspection-tasks\/[^/]+\/(dispatch|urge|close)$/, 'task:manage'],
  ['POST', /^\/api\/inspection-tasks\/[^/]+\/feedback$/, 'task:feedback'],

  ['GET', /^\/api\/mobile\/tasks(\/.*)?$/, 'mobile:task'],
  ['POST', /^\/api\/mobile\/tasks\/[^/]+\/(accept|feedback)$/, 'mobile:task'],

  ['GET', /^\/api\/data-quality(\/.*)?$/, 'quality:view'],
  ['GET', /^\/api\/rules$/, 'rule:view'],
  ['PUT', /^\/api\/rules\/.+$/, 'rule:manage'],
  ['GET', /^\/api\/regulations(\/.*)?$/, 'rule:view'],
  ['POST', /^\/api\/regulations$/, 'rule:manage'],
  ['PUT', /^\/api\/regulations\/.+$/, 'rule:manage'],
  ['DELETE', /^\/api\/regulations\/.+$/, 'rule:manage'],
  ['GET', /^\/api\/backtests(\/.*)?$/, 'backtest:view'],
  ['POST', /^\/api\/backtests$/, 'backtest:run'],
  ['GET', /^\/api\/test-data(\/.*)?$/, 'testdata:view'],
  ['GET', /^\/api\/simulator(\/.*)?$/, 'testdata:view'],
  ['POST', /^\/api\/simulator\/inject$/, 'backtest:run'],

  ['GET', /^\/api\/collect-batches(\/.*)?$/, 'collect:view'],
  ['POST', /^\/api\/collect-batches$/, 'collect:run'],
  ['GET', /^\/api\/integration(\/.*)?$/, 'integration:view'],
  ['POST', /^\/api\/integration(\/.*)?$/, 'integration:manage'],

  ['GET', /^\/api\/data-service\/v1(\/.*)?$/, 'datahub:view'],
  ['GET', /^\/api\/data-hub(\/.*)?$/, 'datahub:view'],
  ['POST', /^\/api\/data-hub(\/.*)?$/, 'datahub:manage'],
  ['PUT', /^\/api\/data-hub(\/.*)?$/, 'datahub:manage'],
  ['GET', /^\/api\/data-sources(\/.*)?$/, 'datasource:manage'],
  ['PUT', /^\/api\/data-sources(\/.*)?$/, 'datasource:manage'],

  ['GET', /^\/api\/reports(\/.*)?$/, 'report:view'],
  ['POST', /^\/api\/files$/, 'file:upload'],
  ['GET', /^\/api\/jev\/evaluation$/, 'jev:evaluate'],
  ['POST', /^\/api\/jev\/evaluation\/apply$/, 'jev:tune'],
  ['GET', /^\/api\/settings(\/snapshot)?$/, 'permission:view'],
  ['PUT', /^\/api\/settings(\/.*)?$/, 'permission:manage'],
  ['POST', /^\/api\/settings\/(reset|reset-demo)$/, 'permission:manage'],
  ['GET', /^\/api\/audit-logs(\/.*)?$/, 'permission:view'],
  ['GET', /^\/api\/permissions$/, 'permission:view']
]

const PUBLIC_API_PATHS = new Set([
  '/api/health',
  '/api/auth/login',
  '/api/mobile/auth/login'
])

function userPermissions(role) {
  if (role === 'admin') return PERMISSION_DEFS.map(d => d.key)
  return [...(store.roles[role]?.permissions || [])]
}

function hasPermission(role, perm) {
  if (role === 'admin') return true
  const perms = store.roles[role]?.permissions
  if (!perms) return false
  return Array.isArray(perms) ? perms.includes(perm) : perms.has(perm)
}

function hasAnyRole(user, ...roles) {
  if (!user) return false
  if (user.role === 'admin') return true
  return roles.includes(user.role)
}

function parseDateParam(val, fallback) {
  if (!val || typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return fallback
  return val.trim()
}

function riskRanking() {
  return [...store.enterprises]
    .filter(e => e.status === 'ACTIVE' || !e.status)
    .sort((a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name))
    .slice(0, 12)
    .map(e => ({
      id: e.id,
      name: e.name,
      industry: e.industry,
      region: e.region,
      riskScore: e.riskScore,
      riskLevel: e.riskLevel,
      pendingEvents: store.events.filter(ev => ev.enterpriseId === e.id && ev.status !== 'CLOSED').length
    }))
}

function enterpriseRow(e) {
  return {
    ...e,
    pointCount: store.points.filter(p => p.enterpriseId === e.id).length,
    pendingEvents: store.events.filter(ev => ev.enterpriseId === e.id && ev.status !== 'CLOSED').length
  }
}

function pointRow(p) {
  let lastMonitorTime = null
  for (const code of p.pollutants || []) {
    const map = store.monitoringByKey.get(`${p.enterpriseId}|${p.id}|${code}`)
    if (!map) continue
    const dates = [...map.keys()].sort()
    const lastDate = dates[dates.length - 1]
    if (lastDate) {
      const rows = map.get(lastDate) || []
      const last = rows[rows.length - 1]
      if (last && (!lastMonitorTime || last.time > lastMonitorTime)) lastMonitorTime = last.time
    }
  }
  return {
    id: p.id,
    enterpriseId: p.enterpriseId,
    outletName: p.outletName,
    pointName: p.pointName,
    pointType: p.pointType,
    status: p.status,
    pollutantCount: (p.pollutants || []).length,
    lastMonitorTime,
    updatedAt: p.updatedAt
  }
}

function catalogRows() {
  return store.catalogs.map(c => {
    const pkgs = store.packages.filter(p => p.datasetCode === c.code)
    const latest = pkgs[0] || null
    const dispatches = store.dataDispatches.filter(d => d.datasetCode === c.code)
    return {
      ...c,
      packageCount: pkgs.length,
      dispatchCount: dispatches.length,
      latestPackageNo: latest?.packageNo || null,
      latestRecordCount: latest?.recordCount || 0,
      latestPublishedAt: latest?.createdAt || null
    }
  })
}

function subscriberRows() {
  return store.subscribers.map(s => {
    const ds = store.dataDispatches.filter(d => d.subscriberCode === s.code)
    const recs = store.dataReceipts.filter(r => r.subscriberCode === s.code)
    const lastRec = recs[recs.length - 1] || null
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      systemType: s.systemType,
      endpoint: s.endpoint,
      appKey: s.appKey,
      datasets: s.datasets,
      datasetList: s.datasets.split(',').map(x => x.trim()).filter(Boolean),
      appSecretMasked: '••••••••',
      enabled: Boolean(s.enabled),
      lastDispatchAt: s.lastDispatchAt,
      dispatchCount: ds.length,
      successCount: ds.filter(d => d.status === 'SENT').length,
      failedCount: ds.filter(d => d.status === 'FAILED').length,
      lastReceiptAt: lastRec?.receivedAt || null
    }
  })
}

function packageRows(limit = 30) {
  return store.packages.slice(0, Math.min(100, Math.max(1, limit))).map(p => {
    const ds = store.dataDispatches.filter(d => d.packageId === p.id)
    return {
      id: p.id,
      packageNo: p.packageNo,
      datasetCode: p.datasetCode,
      datasetName: p.datasetName,
      bizDate: p.bizDate,
      recordCount: p.recordCount,
      status: p.status,
      createdBy: p.createdBy,
      createdAt: p.createdAt,
      dispatchCount: ds.length,
      successCount: ds.filter(d => d.status === 'SENT').length,
      failedCount: ds.filter(d => d.status === 'FAILED').length
    }
  })
}

function dispatchRows(limit = 50, status = null) {
  return store.dataDispatches
    .filter(d => !status || d.status === status)
    .slice(0, Math.min(200, Math.max(1, limit)))
    .map(d => ({
      id: d.id,
      dispatchNo: d.dispatchNo,
      packageId: d.packageId,
      packageNo: d.packageNo,
      subscriberCode: d.subscriberCode,
      subscriberName: d.subscriberName,
      datasetCode: d.datasetCode,
      status: d.status,
      httpStatus: d.httpStatus,
      latencyMs: d.latencyMs,
      retryCount: d.retryCount,
      errorMessage: d.errorMessage,
      sentAt: d.sentAt
    }))
}

function settingsPayload(user) {
  const roles = Object.values(store.roles).map(r => ({
    key: r.key,
    label: r.label,
    permissions: userPermissions(r.key)
  }))
  return {
    roles,
    permissions: PERMISSION_DEFS,
    features: { ...store.features },
    mine: user ? userPermissions(user.role) : [],
    tables: ['app_role', 'app_permission', 'role_permission', 'app_setting', 'data/state.json'],
    permissionManageKey: 'permission:manage',
    persistence: {
      enabled: true,
      storagePath: 'data/state.json',
      lastSavedAt: store.lastSavedAt,
      auditCount: store.auditLogs.length,
      regulationCount: store.regulations.length,
      simulationCount: store.simulations.length
    }
  }
}

export function createApiRouter() {
  const router = express.Router()

  // ---------------- Auth & RBAC Middleware for /api/* ----------------
  router.use('/api', (req, res, next) => {
    const fullPath = `/api${req.path === '/' ? '' : req.path}`
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    if (PUBLIC_API_PATHS.has(fullPath)) return next()

    const token = req.header('X-Token') || (req.header('Authorization') || '').replace(/^Bearer\s+/i, '').trim()
    const user = token ? store.tokens.get(token) : null
    if (!user) {
      return res.status(401).json({ message: '未登录或登录已失效' })
    }
    req.user = user

    if (fullPath === '/api/auth/me' || fullPath === '/api/search' || fullPath === '/api/nav/badges') return next()

    let required = null
    for (const [method, regex, perm] of PERMISSION_RULES) {
      if (method === req.method && regex.test(fullPath)) {
        required = perm
        break
      }
    }
    if (!required) {
      return res.status(403).json({ message: '该接口未开放给当前角色', requiredPermission: 'unregistered' })
    }
    if (!hasPermission(user.role, required)) {
      return res.status(403).json({
        message: '当前角色无权执行该操作',
        requiredPermission: required,
        role: user.role
      })
    }
    return next()
  })

  // ---------------- Health & Auth ----------------
  router.get('/api/health', (_req, res) => {
    res.json({
      status: 'UP',
      service: 'fixed-source-platform',
      time: fmtDateTimeSec(new Date()),
      enterprises: store.enterprises.length,
      events: store.events.length
    })
  })

  function handleLogin(req, res) {
    const { username, password } = req.body || {}
    const account = USERS[String(username || '').trim()]
    if (!account || String(password || '') !== '123456') {
      return res.status(401).json({ message: '账号或密码错误' })
    }
    const token = crypto.randomBytes(20).toString('hex')
    const user = {
      username: account.username,
      name: account.name,
      role: account.role,
      roleLabel: account.roleLabel
    }
    store.tokens.set(token, user)
    store.audit(user.name, 'USER_LOGIN', 'AUTH', user.username, `${user.roleLabel}（${user.username}）登录平台`)
    res.json({
      token,
      user,
      permissions: userPermissions(user.role)
    })
  }

  router.post('/api/auth/login', handleLogin)
  router.post('/api/mobile/auth/login', handleLogin)

  router.get('/api/auth/me', (req, res) => {
    res.json({
      user: req.user,
      permissions: userPermissions(req.user.role)
    })
  })

  // ---------------- Workbench ----------------
  router.get('/api/workbench', (req, res) => {
    const user = req.user
    const role = user?.role || 'analyst'
    const today = fmtDate(new Date())
    const nowTs = Date.now()
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))

    const batchToday = store.batches.filter(b => b.bizDate === today).length
    const batchFailed = store.batches.filter(b => b.bizDate === today && (b.status !== 'SUCCESS' || b.failedCount > 0)).length
    const cluesToday = store.clues.filter(c => c.startTime.startsWith(today) && c.status !== 'REVOKED').length
    const aiPendingList = store.clues.filter(c => c.aiStatus === 'NONE' && c.status !== 'REVOKED' && c.status !== 'CLOSED')
    const aiPending = aiPendingList.length
    const reviewPendingEvents = store.listEvents({ status: 'PENDING' })
    const reviewPending = reviewPendingEvents.length
    const reviewP1 = reviewPendingEvents.filter(e => e.priority === 'P1').length
    const taskPendingList = store.tasks.filter(t => t.status === 'PENDING_DISPATCH')
    const taskDispatchedList = store.tasks.filter(t => t.status === 'DISPATCHED' || t.status === 'IN_PROGRESS')
    const taskFeedbackList = store.tasks.filter(t => t.status === 'FEEDBACK')
    const taskOverdueList = store.tasks.filter(t => t.status !== 'CLOSED' && t.status !== 'FEEDBACK' && t.dueTs < nowTs)
    const closedEvents = store.events.filter(e => e.status === 'CLOSED').length
    const highRiskEnts = store.enterprises.filter(e => (e.status === 'ACTIVE' || !e.status) && (e.riskLevel === 'C' || e.riskLevel === 'D'))
    const qualityOpenList = store.dqIssues.filter(q => q.status === 'OPEN')
    const batchIssueList = store.batches.filter(b => b.status !== 'SUCCESS' || b.failedCount > 0)
    const outboxFailedList = store.outbox.filter(o => o.status === 'FAILED')

    const kpi = (label, value, unit, hint, tone) => ({ label, value, unit, hint, tone })
    const step = (key, label, count, hint, tone, routePath) => ({ key, label, count, hint, tone, path: routePath })
    const mod = (key, title, desc, count, routePath, actionLabel, items) => ({ key, title, desc, count, path: routePath, actionLabel, items })
    const item = (id, title, subtitle, meta, tag, tagTone, routePath) => ({ id, title, subtitle, meta, tag, tagTone, path: routePath })

    const pipeline = [
      step('collect', '数据采集', batchToday, batchFailed > 0 ? '有失败批次' : '今日批次', batchFailed > 0 ? 'alert' : 'ok', '/collect'),
      step('clue', '线索生成', cluesToday, '今日新增', cluesToday > 0 ? 'ok' : 'idle', '/events'),
      step('assess', 'AI / JEV 研判', aiPending, '待研判线索', aiPending > 0 ? 'warn' : 'ok', '/events'),
      step('review', '人工确认', reviewPending, '待复核事件', reviewPending > 0 ? 'alert' : 'ok', '/events'),
      step('task', '生成任务', taskPendingList.length, '待下发', taskPendingList.length > 0 ? 'warn' : 'ok', '/tasks'),
      step('dispatch', '现场执行', taskDispatchedList.length, '已下发/执行中', 'idle', '/tasks'),
      step('feedback', '反馈审核', taskFeedbackList.length, '待审核反馈', taskFeedbackList.length > 0 ? 'warn' : 'ok', '/tasks'),
      step('close', '报告归档', closedEvents, '已闭环事件', closedEvents > 0 ? 'ok' : 'idle', '/reports')
    ]

    const taskItems = (list, state, targetPath = '/tasks') => {
      const tagMap = { PENDING_DISPATCH: '待下发', DISPATCHED: '待接收', IN_PROGRESS: '执行中', FEEDBACK: '待审核', OVERDUE: '超时' }
      return list.slice(0, 5).map(t => item(
        t.id, t.title, `${t.taskNo} · ${entMap[t.enterpriseId]?.name || t.enterpriseId}`,
        `截止 ${t.dueAt}`, tagMap[state] || state, state === 'OVERDUE' ? 'red' : 'amber', targetPath
      ))
    }

    const eventItems = () => reviewPendingEvents.slice(0, 5).map(ev => item(
      ev.id, ev.title, `${ev.enterpriseName} · ${ev.pollutantName}`,
      `${ev.startTime} · 可信度 ${ev.credibility}`, ev.priority,
      ev.priority === 'P1' ? 'red' : ev.priority === 'P2' ? 'amber' : 'navy', `/events/${ev.id}`
    ))

    const clueItems = () => [...aiPendingList].sort((a, b) => b.startTime.localeCompare(a.startTime)).slice(0, 5).map(c => item(
      c.id, c.ruleName, `${entMap[c.enterpriseId]?.name || ''} · ${POLLUTANT_MAP[c.pollutantCode]?.name || c.pollutantCode}`,
      `${c.startTime} · ${c.clueNo}`, '待研判', 'amber', c.eventId ? `/events/${c.eventId}` : '/events'
    ))

    const batchItems = (lim = 4) => batchIssueList.slice(0, lim).map(b => item(
      b.id, `批次 ${b.batchNo}`, `业务日 ${b.bizDate} · 失败 ${b.failedCount} 条`,
      `应收 ${b.expectedCount} / 实收 ${b.receivedCount}`, b.status, 'red', '/collect'
    ))

    const qualityItems = () => [...qualityOpenList].sort((a, b) => b.monitorDate.localeCompare(a.monitorDate)).slice(0, 5).map(q => item(
      q.id, q.issueType, `${entMap[q.enterpriseId]?.name || ''} · ${POLLUTANT_MAP[q.pollutantCode]?.name || q.pollutantCode}`,
      `${q.monitorDate} · ${q.detail}`, q.severity, 'amber', '/data-quality'
    ))

    const enterpriseItems = () => [...highRiskEnts].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5).map(e => item(
      e.id, e.name, `${e.industry} · ${e.region}`, `风险分 ${e.riskScore}`, e.riskLevel, 'red', `/enterprises/${e.id}`
    ))

    const outboxItems = () => outboxFailedList.slice(0, 5).map(o => {
      const t = store.tasks.find(x => x.id === o.taskId)
      return item(o.id, `下发失败 ${o.taskNo}`, entMap[t?.enterpriseId]?.name || '', `消息 ${o.messageNo} · 重试 ${o.retryCount} 次`, 'FAILED', 'red', '/integration')
    })

    let kpis
    let modules
    if (role === 'reviewer') {
      kpis = [
        kpi('待复核事件', reviewPending, '件', '等待人工研判', 'amber'),
        kpi('P1 待复核', reviewP1, '件', '优先处置', 'red'),
        kpi('待下发任务', taskPendingList.length, '件', '确认后待派单', 'navy'),
        kpi('超时任务', taskOverdueList.length, '件', '已超过 SLA', 'red')
      ]
      modules = [
        mod('review-events', '待复核事件', '按 P1→P3 排序，点开进入案件页完成研判', reviewPending, '/events', '查看全部', eventItems()),
        mod('pending-tasks', '待下发任务', '线索已确认，等待派单到现场', taskPendingList.length, '/tasks', '去下发', taskItems(taskPendingList, 'PENDING_DISPATCH')),
        mod('feedback-tasks', '待审核反馈', '现场已提交，需要审核并决定是否闭环', taskFeedbackList.length, '/tasks', '去审核', taskItems(taskFeedbackList, 'FEEDBACK')),
        mod('overdue-tasks', '超时督办', '超过 SLA 时限，优先催办', taskOverdueList.length, '/tasks', '去督办', taskItems(taskOverdueList, 'OVERDUE'))
      ]
    } else if (role === 'admin') {
      kpis = [
        kpi('今日批次', batchToday, '个', '应收数据已入库', 'navy'),
        kpi('失败批次', batchFailed, '个', '需排查采集链路', 'red'),
        kpi('质量问题', qualityOpenList.length, '条', '待处理数据异常', 'amber'),
        kpi('超时任务', taskOverdueList.length, '件', '已超过 SLA', 'red')
      ]
      modules = [
        mod('collect-issues', '采集失败/异常', '排查数据源、批次和补采', batchIssueList.length, '/collect', '查看批次', batchItems(5)),
        mod('quality-issues', '数据质量问题', '按类型和点位排查数据异常', qualityOpenList.length, '/data-quality', '去排查', qualityItems()),
        mod('dispatch-issues', '下发异常', 'outbox 失败消息，可重试下发', outboxFailedList.length, '/integration', '去对账', outboxItems()),
        mod('overdue-tasks', '超时任务', '超过 SLA，可能影响闭环率', taskOverdueList.length, '/tasks', '查看任务', taskItems(taskOverdueList, 'OVERDUE'))
      ]
    } else if (role === 'inspector') {
      const disp = store.tasks.filter(t => t.status === 'DISPATCHED')
      const doing = store.tasks.filter(t => t.status === 'IN_PROGRESS')
      kpis = [
        kpi('待接收', disp.length, '件', '已下发未接收', 'amber'),
        kpi('执行中', doing.length, '件', '现场处理中', 'navy'),
        kpi('已反馈', taskFeedbackList.length, '件', '等待审核', 'teal'),
        kpi('超时任务', taskOverdueList.length, '件', '注意时限', 'red')
      ]
      modules = [
        mod('mobile-new', '待接收任务', '在移动端接收后开始现场核查', disp.length, '/m/tasks', '打开移动端', taskItems(disp, 'DISPATCHED', '/m/tasks')),
        mod('mobile-doing', '执行中任务', '拍照取证并提交反馈', doing.length, '/m/tasks', '打开移动端', taskItems(doing, 'IN_PROGRESS', '/m/tasks')),
        mod('mobile-feedback', '已反馈任务', '反馈已提交，等待审核', taskFeedbackList.length, '/m/tasks', '查看任务', taskItems(taskFeedbackList, 'FEEDBACK', '/m/tasks'))
      ]
    } else {
      kpis = [
        kpi('今日采集', batchToday, '批次', batchFailed > 0 ? '存在异常批次' : '采集正常', 'navy'),
        kpi('今日新线索', cluesToday, '条', '规则命中生成', 'teal'),
        kpi('待研判线索', aiPending, '条', '尚未生成 AI/JEV', 'amber'),
        kpi('高风险企业', highRiskEnts.length, '家', 'C/D 级风险', 'red')
      ]
      modules = [
        mod('ai-pending', '待研判线索', '尚未生成 AI / JEV 结论，建议先跑辅助判断', aiPending, '/events', '去研判', clueItems()),
        mod('collect-issues', '采集异常', '失败或缺失批次，先确认数据是否可用', batchIssueList.length, '/collect', '查看批次', batchItems(4)),
        mod('quality-issues', '数据质量问题', '缺失、恒值、突变等待处理', qualityOpenList.length, '/data-quality', '去排查', qualityItems()),
        mod('high-risk', '高风险企业', '重点关注风险企业画像和近期事件', highRiskEnts.length, '/enterprises', '查看画像', enterpriseItems())
      ]
    }

    res.json({
      userName: user?.name || '',
      role,
      roleLabel: user?.roleLabel || '监测分析人员',
      date: today,
      pipeline,
      kpis,
      modules
    })
  })

  // ---------------- Dashboard Overview ----------------
  router.get('/api/dashboard/overview', (_req, res) => {
    const today = fmtDate(new Date())
    const d7 = addDays(today, -7)
    const nowTs = Date.now()
    const activeEnts = store.enterprises.filter(e => e.status === 'ACTIVE' || !e.status)
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))

    let monitorRowsToday = 0
    for (const map of store.monitoringByKey.values()) {
      monitorRowsToday += (map.get(today) || []).length
    }
    const totalTasks = store.tasks.length
    const closedTasks = store.tasks.filter(t => t.status === 'CLOSED').length
    const closureRate = totalTasks === 0 ? 0 : round((closedTasks * 100) / totalTasks, 1)

    const riskDistribution = ['A', 'B', 'C', 'D'].map(level => ({
      level,
      count: activeEnts.filter(e => e.riskLevel === level).length
    })).filter(x => x.count > 0)

    const trendMap = new Map()
    for (let i = 7; i >= 0; i--) {
      trendMap.set(addDays(today, -i), { bizDay: addDays(today, -i), total: 0, highCount: 0 })
    }
    for (const ev of store.events) {
      const day = ev.startTime.slice(0, 10)
      if (trendMap.has(day)) {
        const entry = trendMap.get(day)
        entry.total++
        if (ev.maxSeverity === 'HIGH') entry.highCount++
      }
    }

    const regionMap = new Map()
    for (const e of store.enterprises) {
      const cur = regionMap.get(e.region) || { region: e.region, count: 0, scoreSum: 0, highRisk: 0, activeCount: 0, eventCount: 0 }
      cur.count++
      cur.scoreSum += e.riskScore
      if (e.riskLevel === 'C' || e.riskLevel === 'D') cur.highRisk++
      if (e.status === 'ACTIVE' || !e.status) cur.activeCount++
      regionMap.set(e.region, cur)
    }
    for (const ev of store.events) {
      if (ev.status === 'CLOSED') continue
      const ent = entMap[ev.enterpriseId]
      if (ent && regionMap.has(ent.region)) regionMap.get(ent.region).eventCount++
    }
    const regionStats = [...regionMap.values()]
      .map(r => ({ region: r.region, count: r.count, avgRisk: round(r.scoreSum / r.count, 1), highRisk: r.highRisk, activeCount: r.activeCount, eventCount: r.eventCount }))
      .sort((a, b) => b.count - a.count || b.avgRisk - a.avgRisk)

    const indMap = new Map()
    for (const e of activeEnts) {
      const cur = indMap.get(e.industry) || { industry: e.industry, count: 0, scoreSum: 0, highRisk: 0 }
      cur.count++
      cur.scoreSum += e.riskScore
      if (e.riskLevel === 'C' || e.riskLevel === 'D') cur.highRisk++
      indMap.set(e.industry, cur)
    }
    const industryStats = [...indMap.values()]
      .map(x => ({ industry: x.industry, count: x.count, avgRisk: round(x.scoreSum / x.count, 1), highRisk: x.highRisk }))
      .sort((a, b) => b.avgRisk - a.avgRisk || b.count - a.count)

    const ruleCountMap = new Map()
    for (const c of store.clues) {
      const cur = ruleCountMap.get(c.ruleCode) || { ruleCode: c.ruleCode, ruleName: c.ruleName, count: 0 }
      cur.count++
      ruleCountMap.set(c.ruleCode, cur)
    }
    const ruleStats = [...ruleCountMap.values()].sort((a, b) => b.count - a.count)

    const countBy = (arr, field) => {
      const m = new Map()
      for (const x of arr) m.set(x[field], (m.get(x[field]) || 0) + 1)
      return [...m.entries()].map(([k, count]) => ({ [field]: k, count })).sort((a, b) => b.count - a.count)
    }

    const openTasks = store.tasks
      .filter(t => t.status !== 'CLOSED')
      .sort((a, b) => {
        const rank = s => (s === 'DISPATCHED' ? 1 : s === 'IN_PROGRESS' ? 2 : 3)
        return rank(a.status) - rank(b.status) || a.dueTs - b.dueTs
      })
      .slice(0, 5)
      .map(t => ({
        id: t.id, taskNo: t.taskNo, title: t.title, status: t.status, assignee: t.assignee,
        dueAt: t.dueAt, urgeCount: t.urgeCount,
        slaStatus: t.dueTs < nowTs ? 'OVERDUE' : 'NORMAL',
        enterpriseName: entMap[t.enterpriseId]?.name || ''
      }))

    const mapEnterprises = activeEnts
      .filter(e => e.longitude != null && e.latitude != null)
      .sort((a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name))
      .map(e => ({
        id: e.id, name: e.name, industry: e.industry, region: e.region,
        riskScore: e.riskScore, riskLevel: e.riskLevel,
        longitude: e.longitude, latitude: e.latitude, productionStatus: e.productionStatus,
        pointCount: store.points.filter(p => p.enterpriseId === e.id).length,
        pendingEvents: store.events.filter(ev => ev.enterpriseId === e.id && ev.status !== 'CLOSED').length
      }))

    const latestBatch = [...store.batches].sort((a, b) => b.id - a.id)[0] || null

    res.json({
      enterpriseCount: store.enterprises.length,
      activeEnterpriseCount: activeEnts.length,
      inactiveEnterpriseCount: store.enterprises.length - activeEnts.length,
      highRiskCount: activeEnts.filter(e => e.riskLevel === 'C' || e.riskLevel === 'D').length,
      pointCount: store.points.length,
      eventPending: store.events.filter(e => e.status !== 'CLOSED').length,
      cluePending: store.clues.filter(c => c.status === 'PENDING').length,
      taskOpen: store.tasks.filter(t => t.status !== 'CLOSED').length,
      taskClosed: closedTasks,
      slaOverdue: store.tasks.filter(t => t.status !== 'CLOSED' && t.dueTs < nowTs).length,
      totalClues: store.clues.length,
      aiDone: store.clues.filter(c => c.aiStatus === 'DONE').length,
      aiRefusal: [...store.aiAssessments.values()].filter(a => a.refusal).length,
      openIssues: store.dqIssues.filter(q => q.status === 'OPEN').length,
      qualityIssues7d: store.dqIssues.filter(q => q.monitorDate >= d7).length,
      monitorRowsToday,
      closureRate,
      riskDistribution,
      eventTrend: [...trendMap.values()],
      regionStats,
      industryStats,
      ruleStats,
      taskStatus: countBy(store.tasks, 'status'),
      eventPriorityStats: countBy(store.events.filter(e => e.status !== 'CLOSED'), 'priority').sort((a, b) => a.priority.localeCompare(b.priority)),
      eventStatusStats: countBy(store.events, 'status'),
      mapEnterprises,
      recentEvents: store.listEvents().slice(0, 8),
      riskRanking: riskRanking(),
      openTasks,
      latestBatch
    })
  })

  // ---------------- Cockpit Overview ----------------
  router.get('/api/cockpit/overview', (_req, res) => {
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const totalTasks = store.tasks.length
    const closedTasks = store.tasks.filter(t => t.status === 'CLOSED').length
    const regionsMap = new Map()
    for (const e of store.enterprises) {
      const cur = regionsMap.get(e.region) || {
        region: e.region, enterpriseCount: 0, scoreSum: 0, highRisk: 0,
        eventCount: 0, closedEvents: 0, taskCount: 0, closedTasks: 0
      }
      cur.enterpriseCount++
      cur.scoreSum += e.riskScore
      if (e.riskLevel === 'C' || e.riskLevel === 'D') cur.highRisk++
      regionsMap.set(e.region, cur)
    }
    for (const ev of store.events) {
      const r = entMap[ev.enterpriseId]?.region
      if (r && regionsMap.has(r)) {
        regionsMap.get(r).eventCount++
        if (ev.status === 'CLOSED') regionsMap.get(r).closedEvents++
      }
    }
    for (const t of store.tasks) {
      const r = entMap[t.enterpriseId]?.region
      if (r && regionsMap.has(r)) {
        regionsMap.get(r).taskCount++
        if (t.status === 'CLOSED') regionsMap.get(r).closedTasks++
      }
    }
    const regions = [...regionsMap.values()]
      .map(r => ({
        region: r.region, enterpriseCount: r.enterpriseCount,
        avgRisk: round(r.scoreSum / r.enterpriseCount, 1), highRisk: r.highRisk,
        eventCount: r.eventCount, closedEvents: r.closedEvents,
        taskCount: r.taskCount, closedTasks: r.closedTasks
      }))
      .sort((a, b) => b.avgRisk - a.avgRisk)

    const indMap = new Map()
    for (const e of store.enterprises) {
      const cur = indMap.get(e.industry) || { industry: e.industry, enterpriseCount: 0, scoreSum: 0, highRisk: 0, eventCount: 0 }
      cur.enterpriseCount++
      cur.scoreSum += e.riskScore
      if (e.riskLevel === 'C' || e.riskLevel === 'D') cur.highRisk++
      indMap.set(e.industry, cur)
    }
    for (const ev of store.events) {
      const ind = entMap[ev.enterpriseId]?.industry
      if (ind && indMap.has(ind)) indMap.get(ind).eventCount++
    }
    const industries = [...indMap.values()]
      .map(x => ({ industry: x.industry, enterpriseCount: x.enterpriseCount, avgRisk: round(x.scoreSum / x.enterpriseCount, 1), highRisk: x.highRisk, eventCount: x.eventCount }))
      .sort((a, b) => b.avgRisk - a.avgRisk)

    const matrixMap = new Map()
    for (const e of store.enterprises) {
      const k = `${e.region}|${e.riskLevel}`
      const cur = matrixMap.get(k) || { region: e.region, riskLevel: e.riskLevel, count: 0 }
      cur.count++
      matrixMap.set(k, cur)
    }

    const rbrMap = new Map()
    for (const c of store.clues) {
      const reg = entMap[c.enterpriseId]?.region || ''
      const k = `${reg}|${c.ruleName}`
      const cur = rbrMap.get(k) || { region: reg, ruleName: c.ruleName, count: 0 }
      cur.count++
      rbrMap.set(k, cur)
    }

    res.json({
      enterpriseCount: store.enterprises.length,
      regionCount: regions.length,
      highRiskCount: store.enterprises.filter(e => e.riskLevel === 'C' || e.riskLevel === 'D').length,
      eventPending: store.events.filter(e => e.status !== 'CLOSED').length,
      taskOpen: store.tasks.filter(t => t.status !== 'CLOSED').length,
      aiRefusal: [...store.aiAssessments.values()].filter(a => a.refusal).length,
      closureRate: totalTasks === 0 ? 0 : round((closedTasks * 100) / totalTasks, 1),
      regions,
      industries,
      riskMatrix: [...matrixMap.values()].sort((a, b) => a.region.localeCompare(b.region) || a.riskLevel.localeCompare(b.riskLevel)),
      ruleByRegion: [...rbrMap.values()].sort((a, b) => b.count - a.count).slice(0, 40),
      topEvents: store.listEvents().slice(0, 8)
    })
  })

  // ---------------- Enterprises & Monitor Points ----------------
  router.get('/api/enterprises', (req, res) => {
    const { keyword, region, riskLevel, status } = req.query
    const kw = String(keyword || '').trim().toLowerCase()
    const list = store.enterprises
      .filter(e => {
        if (kw && !e.name.toLowerCase().includes(kw) && !e.industry.toLowerCase().includes(kw) && !(e.creditCode || '').toLowerCase().includes(kw)) return false
        if (region && e.region !== region) return false
        if (riskLevel && e.riskLevel !== riskLevel) return false
        if (status && e.status !== status) return false
        return true
      })
      .sort((a, b) => ((a.status === 'ACTIVE' ? 0 : 1) - (b.status === 'ACTIVE' ? 0 : 1)) || b.riskScore - a.riskScore || a.name.localeCompare(b.name))
      .map(enterpriseRow)
    res.json(list)
  })

  router.get('/api/enterprises/compare', (req, res) => {
    const raw = String(req.query.ids || '')
    const ids = raw.split(',').map(s => s.trim()).filter(Boolean)
    if (!ids.length) return res.json([])
    res.json(store.compareEnterprises(ids))
  })

  router.post('/api/enterprises', (req, res) => {
    const body = req.body || {}
    const name = String(body.name || '').trim()
    const creditCode = String(body.creditCode || '').trim()
    const region = String(body.region || '').trim()
    if (!name || !creditCode || !region) {
      return res.status(400).json({ message: '企业名称、统一社会信用代码和所属区域不能为空' })
    }
    if (store.enterprises.some(e => e.name === name || e.creditCode === creditCode)) {
      return res.status(409).json({ message: '企业名称或统一社会信用代码已存在' })
    }
    const maxNum = store.enterprises.reduce((m, e) => {
      const match = /^E(\d+)$/.exec(e.id)
      return match ? Math.max(m, Number(match[1])) : m
    }, 0)
    const id = `E${String(maxNum + 1).padStart(3, '0')}`
    const ent = {
      id,
      name,
      industry: String(body.industry || '其他').trim() || '其他',
      region,
      managementLevel: body.managementLevel === '重点' ? '重点' : '一般',
      creditCode,
      address: body.address || '',
      legalRepresentative: body.legalRepresentative || '',
      contactName: body.contactName || '',
      contactPhone: body.contactPhone || '',
      longitude: body.longitude != null && body.longitude !== '' ? Number(body.longitude) : 116.40,
      latitude: body.latitude != null && body.latitude !== '' ? Number(body.latitude) : 39.91,
      productionStatus: body.productionStatus || 'NORMAL',
      permitNo: body.permitNo || '',
      status: body.status || 'ACTIVE',
      remark: body.remark || '',
      riskScore: 0,
      riskLevel: 'A',
      updatedAt: fmtDateTime(new Date())
    }
    store.enterprises.push(ent)
    store.audit(req.user.name, 'CREATE_ENTERPRISE', 'ENTERPRISE', id, `新增企业台账：${name}`)
    res.json(enterpriseRow(ent))
  })

  router.put('/api/enterprises/:id', (req, res) => {
    const ent = store.enterprises.find(e => e.id === req.params.id)
    if (!ent) return res.status(404).json({ message: '企业不存在' })
    const body = req.body || {}
    const name = String(body.name ?? ent.name).trim()
    const creditCode = String(body.creditCode ?? ent.creditCode).trim()
    if (!name || !creditCode) return res.status(400).json({ message: '企业名称和信用代码不能为空' })
    if (store.enterprises.some(e => e.id !== ent.id && (e.name === name || e.creditCode === creditCode))) {
      return res.status(409).json({ message: '企业名称或统一社会信用代码已存在' })
    }
    Object.assign(ent, {
      name,
      industry: String(body.industry ?? ent.industry).trim() || '其他',
      region: String(body.region ?? ent.region).trim(),
      managementLevel: body.managementLevel ?? ent.managementLevel,
      creditCode,
      address: body.address ?? ent.address,
      legalRepresentative: body.legalRepresentative ?? ent.legalRepresentative,
      contactName: body.contactName ?? ent.contactName,
      contactPhone: body.contactPhone ?? ent.contactPhone,
      longitude: body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : ent.longitude,
      latitude: body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : ent.latitude,
      productionStatus: body.productionStatus ?? ent.productionStatus,
      permitNo: body.permitNo ?? ent.permitNo,
      status: body.status ?? ent.status,
      remark: body.remark ?? ent.remark,
      updatedAt: fmtDateTime(new Date())
    })
    store.audit(req.user.name, 'UPDATE_ENTERPRISE', 'ENTERPRISE', ent.id, `维护企业台账：${ent.name}`)
    res.json(enterpriseRow(ent))
  })

  router.post('/api/enterprises/:id/points', (req, res) => {
    const ent = store.enterprises.find(e => e.id === req.params.id)
    if (!ent) return res.status(404).json({ message: '企业不存在' })
    const body = req.body || {}
    const pointName = String(body.pointName || '').trim()
    const outletName = String(body.outletName || '').trim()
    if (!pointName || !outletName) return res.status(400).json({ message: '监测点名称和排口名称不能为空' })
    const digits = ent.id.replace(/\D/g, '')
    const prefix = digits ? `P${digits}-` : `P-${ent.id}-`
    const maxSuffix = store.points
      .filter(p => p.id.startsWith(prefix))
      .reduce((m, p) => Math.max(m, Number(p.id.slice(prefix.length)) || 0), 0)
    const pt = {
      id: `${prefix}${maxSuffix + 1}`,
      enterpriseId: ent.id,
      outletName,
      pointName,
      pointType: body.pointType || '废气',
      pollutants: body.pointType === '废水' ? ['COD', 'NH3N'] : ['SO2', 'NOX', 'PM'],
      status: body.status || 'NORMAL',
      updatedAt: fmtDateTime(new Date())
    }
    store.points.push(pt)
    store.audit(req.user.name, 'CREATE_POINT', 'ENTERPRISE', pt.id, `新增监测点：${pointName}`)
    res.json(pointRow(pt))
  })

  router.put('/api/monitor-points/:pointId', (req, res) => {
    const pt = store.points.find(p => p.id === req.params.pointId)
    if (!pt) return res.status(404).json({ message: '监测点不存在' })
    const body = req.body || {}
    pt.outletName = String(body.outletName ?? pt.outletName).trim()
    pt.pointName = String(body.pointName ?? pt.pointName).trim()
    pt.pointType = body.pointType ?? pt.pointType
    pt.status = body.status ?? pt.status
    pt.updatedAt = fmtDateTime(new Date())
    store.audit(req.user.name, 'UPDATE_POINT', 'ENTERPRISE', pt.id, `维护监测点：${pt.pointName}`)
    res.json(pointRow(pt))
  })

  router.get('/api/enterprises/:id/profile', (req, res) => {
    const ent = store.enterprises.find(e => e.id === req.params.id)
    if (!ent) return res.status(404).json({ message: '企业不存在' })
    const points = store.points.filter(p => p.enterpriseId === ent.id).map(pointRow)
    const snaps = store.riskSnapshots.get(ent.id) || []
    const latestSnap = snaps[snaps.length - 1] || null
    const events = store.listEvents({ enterpriseId: ent.id }).slice(0, 12)
    const tasks = store.tasks
      .filter(t => t.enterpriseId === ent.id)
      .sort((a, b) => b.id - a.id)
      .slice(0, 10)
      .map(t => ({ id: t.id, taskNo: t.taskNo, title: t.title, status: t.status, assignee: t.assignee, dueAt: t.dueAt, feedbackAt: t.feedbackAt }))
    const riskTrend = snaps.slice(-7).map(s => ({ bizDay: s.bizDay, score: s.score }))
    const rMap = new Map()
    for (const c of store.clues.filter(x => x.enterpriseId === ent.id)) {
      const cur = rMap.get(c.ruleCode) || { ruleCode: c.ruleCode, ruleName: c.ruleName, count: 0 }
      cur.count++
      rMap.set(c.ruleCode, cur)
    }
    res.json({
      enterprise: ent,
      points,
      risk: latestSnap ? { score: latestSnap.score, level: latestSnap.level, createdAt: latestSnap.createdAt, factors: latestSnap.factors } : {},
      events,
      tasks,
      riskTrend,
      ruleStats: [...rMap.values()].sort((a, b) => b.count - a.count)
    })
  })

  router.get('/api/enterprises/:id/risk', (req, res) => {
    const ent = store.enterprises.find(e => e.id === req.params.id)
    if (!ent) return res.status(404).json({ message: '企业不存在' })
    const snaps = store.riskSnapshots.get(ent.id) || []
    const latestSnap = snaps[snaps.length - 1] || null
    res.json({
      enterprise: { id: ent.id, name: ent.name, industry: ent.industry, region: ent.region, riskScore: ent.riskScore, riskLevel: ent.riskLevel },
      risk: latestSnap ? { score: latestSnap.score, level: latestSnap.level, createdAt: latestSnap.createdAt, factors: latestSnap.factors } : {},
      events: store.listEvents({ enterpriseId: ent.id })
    })
  })

  router.get('/api/risk/ranking', (_req, res) => {
    res.json(riskRanking())
  })

  // ---------------- Monitoring Trend & Analysis ----------------
  router.get('/api/monitoring/trend', (req, res) => {
    const enterpriseId = String(req.query.enterpriseId || '')
    const hours = Math.min(168, Math.max(6, Number(req.query.hours) || 48))
    const points = store.points
      .filter(p => p.enterpriseId === enterpriseId)
      .map(p => ({ id: p.id, pointName: p.pointName, pointType: p.pointType }))
    if (!points.length) return res.json({ points: [], series: [] })
    const pid = points.some(p => p.id === req.query.pointId) ? String(req.query.pointId) : points[0].id
    const pt = store.points.find(p => p.id === pid)
    const pollutants = (pt?.pollutants || []).map(code => POLLUTANT_MAP[code]).filter(Boolean)
    const code = pollutants.some(p => p.code === req.query.pollutantCode) ? String(req.query.pollutantCode) : (pollutants[0]?.code || 'SO2')
    const map = store.monitoringByKey.get(`${enterpriseId}|${pid}|${code}`)
    const daysCount = Math.ceil(hours / 24) + 1
    const today = fmtDate(new Date())
    const allRows = []
    if (map) {
      for (let i = daysCount; i >= 0; i--) {
        const rows = map.get(addDays(today, -i)) || []
        for (const r of rows) allRows.push(r)
      }
    }
    const series = allRows.slice(-hours).map(r => ({
      time: r.time,
      value: r.measuredValue,
      status: r.dataStatus,
      convertedValue: r.convertedValue,
      flowValue: r.flowValue
    }))
    res.json({
      points,
      pollutants,
      pointId: pid,
      pollutantCode: code,
      pollutant: POLLUTANT_MAP[code] || {},
      series
    })
  })

  router.get('/api/monitoring/analysis', (req, res) => {
    const enterpriseId = String(req.query.enterpriseId || '')
    const windowDays = Math.min(30, Math.max(1, Number(req.query.days) || 7))
    const empty = {
      enterpriseId,
      days: windowDays,
      points: [],
      pollutants: [],
      daily: [],
      hourly: [],
      heatmap: [],
      heatDates: [],
      profile: [],
      stats: {
        sampleCount: 0, expectedSamples: windowDays * 24, completeness: 0,
        exceedHours: 0, abnormalHours: 0, avg: null, max: null, min: null,
        latestAvg: null, latestMax: null, latestCompleteness: 0, latestExceedHours: 0
      }
    }
    const points = store.points
      .filter(p => p.enterpriseId === enterpriseId)
      .map(p => ({ id: p.id, pointName: p.pointName, pointType: p.pointType }))
    empty.points = points
    if (!points.length) return res.json(empty)

    const pid = points.some(p => p.id === req.query.pointId) ? String(req.query.pointId) : points[0].id
    const pt = store.points.find(p => p.id === pid)
    const pollutants = (pt?.pollutants || []).map(c => POLLUTANT_MAP[c]).filter(Boolean)
    empty.pointId = pid
    empty.pollutants = pollutants
    if (!pollutants.length) return res.json(empty)

    const code = pollutants.some(p => p.code === req.query.pollutantCode) ? String(req.query.pollutantCode) : pollutants[0].code
    const pollutant = POLLUTANT_MAP[code]
    const limit = pollutant.limitValue
    const map = store.monitoringByKey.get(`${enterpriseId}|${pid}|${code}`)
    if (!map || map.size === 0) return res.json({ ...empty, pollutantCode: code, pollutant })

    const allDates = [...map.keys()].sort()
    const dataMaxDate = allDates[allDates.length - 1]
    let latestDate = dataMaxDate
    if (req.query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.endDate))) {
      const reqEnd = String(req.query.endDate)
      if (reqEnd <= dataMaxDate) latestDate = reqEnd
    }
    const startDate = addDays(latestDate, -(windowDays - 1))

    const daily = []
    const normalizedRows = []
    let totalSamples = 0
    let totalSum = 0
    let periodMax = -Infinity
    let periodMin = Infinity
    let totalExceed = 0
    let totalAbnormal = 0
    let peakDate = null

    for (let i = 0; i < windowDays; i++) {
      const d = addDays(startDate, i)
      const dayRows = (map.get(d) || []).map(r => ({
        bizDate: d, time: r.time, hour: r.hour, value: r.measuredValue, status: r.dataStatus
      }))
      let daySum = 0, dayMax = -Infinity, dayMin = Infinity, dayExceed = 0, dayAbnormal = 0
      for (const r of dayRows) {
        daySum += r.value
        dayMax = Math.max(dayMax, r.value)
        dayMin = Math.min(dayMin, r.value)
        if (limit > 0 && r.value > limit) dayExceed++
        if (r.status !== 'NORMAL') dayAbnormal++
        normalizedRows.push(r)
      }
      const sc = dayRows.length
      daily.push({
        date: d,
        sampleCount: sc,
        avg: sc === 0 ? null : round(daySum / sc, 4),
        max: sc === 0 ? null : round(dayMax, 4),
        min: sc === 0 ? null : round(dayMin, 4),
        exceedHours: dayExceed,
        abnormalCount: dayAbnormal,
        completeness: Math.min(100, Math.round((sc * 100) / 24)),
        status: sc === 0 ? 'NO_DATA' : dayExceed > 0 ? 'EXCEED' : 'NORMAL'
      })
      totalSamples += sc
      totalSum += daySum
      if (sc > 0) {
        if (dayMax > periodMax) { periodMax = dayMax; peakDate = d }
        periodMin = Math.min(periodMin, dayMin)
      }
      totalExceed += dayExceed
      totalAbnormal += dayAbnormal
    }

    const latestByHour = new Map((map.get(latestDate) || []).map(r => [r.hour, r]))
    const hourly = []
    for (let h = 0; h < 24; h++) {
      const r = latestByHour.get(h)
      hourly.push({
        time: `${latestDate} ${String(h).padStart(2, '0')}:00`,
        hour: h,
        value: r ? r.measuredValue : null,
        status: r ? r.dataStatus : 'MISSING',
        exceed: r ? (limit > 0 && r.measuredValue > limit) : false
      })
    }

    const heatDays = Math.min(7, windowDays)
    const heatStart = addDays(latestDate, -(heatDays - 1))
    const heatDates = []
    const heatmap = []
    for (let i = 0; i < heatDays; i++) {
      const d = addDays(heatStart, i)
      heatDates.push(d)
      for (const r of map.get(d) || []) {
        heatmap.push({ date: d, hour: r.hour, value: r.measuredValue, status: r.dataStatus })
      }
    }

    const profile = []
    for (let h = 0; h < 24; h++) {
      const hrs = normalizedRows.filter(r => r.hour === h)
      const count = hrs.length
      profile.push({
        hour: h,
        avg: count === 0 ? null : round(hrs.reduce((s, r) => s + r.value, 0) / count, 4),
        max: count === 0 ? null : round(Math.max(...hrs.map(r => r.value)), 4),
        count
      })
    }

    const latestDaily = daily[daily.length - 1] || {}
    res.json({
      enterpriseId,
      days: windowDays,
      points,
      pointId: pid,
      pollutants,
      pollutantCode: code,
      pollutant,
      latestDate,
      dataMaxDate,
      startDate,
      rowCount: normalizedRows.length,
      daily,
      hourly,
      heatmap,
      heatDates,
      profile,
      stats: {
        sampleCount: totalSamples,
        expectedSamples: windowDays * 24,
        completeness: Math.min(100, Math.round((totalSamples * 100) / (windowDays * 24))),
        avg: totalSamples === 0 ? null : round(totalSum / totalSamples, 4),
        max: totalSamples === 0 ? null : round(periodMax, 4),
        min: totalSamples === 0 ? null : round(periodMin, 4),
        exceedHours: totalExceed,
        abnormalHours: totalAbnormal,
        peakDate,
        latestAvg: latestDaily.avg ?? null,
        latestMax: latestDaily.max ?? null,
        latestCompleteness: latestDaily.completeness ?? 0,
        latestExceedHours: latestDaily.exceedHours ?? 0
      }
    })
  })

  // ---------------- Events & Clues ----------------
  router.get('/api/events', (req, res) => {
    const { status, priority, enterpriseId, keyword } = req.query
    res.json(store.listEvents({
      status: status || undefined,
      priority: priority || undefined,
      enterpriseId: enterpriseId || undefined,
      keyword: keyword || undefined
    }))
  })

  router.get('/api/events/:id', (req, res) => {
    const detail = store.getEventDetail(req.params.id)
    if (!detail) return res.status(404).json({ message: '事件不存在' })
    res.json(detail)
  })

  router.post('/api/events/:id/split', (req, res) => {
    const sourceId = Number(req.params.id)
    const source = store.events.find(e => e.id === sourceId)
    if (!source) return res.status(404).json({ message: '事件不存在' })
    const clueIds = (req.body?.clueIds || []).map(Number)
    const sourceClues = store.clues.filter(c => c.eventId === sourceId)
    const selected = sourceClues.filter(c => clueIds.includes(c.id))
    if (!selected.length || selected.length >= sourceClues.length) {
      return res.status(400).json({ message: '请选择部分线索进行拆分（不能全选或为空）' })
    }
    const id = store.seq.event++
    const dayStr = source.startTime.slice(0, 10)
    const newEv = {
      ...source,
      id,
      eventNo: `EV${dayStr.replace(/-/g, '')}${String(id).padStart(4, '0')}`,
      eventKey: `${source.eventKey}|split-${id}`
    }
    store.events.push(newEv)
    for (const c of selected) c.eventId = newEv.id
    store.rebuildEventsForDate(dayStr)
    store.audit(req.user.name, 'SPLIT_EVENT', 'EVENT', sourceId, `拆分 ${selected.length} 条线索到新事件 ${newEv.eventNo}`)
    res.json({ sourceEvent: store.getEventDetail(sourceId), newEvent: store.getEventDetail(newEv.id) })
  })

  router.post('/api/events/merge', (req, res) => {
    const eventIds = [...new Set((req.body?.eventIds || []).map(Number))]
    if (eventIds.length < 2) return res.status(400).json({ message: '至少需要选择 2 条事件进行合并' })
    const list = eventIds.map(id => store.events.find(e => e.id === id)).filter(Boolean)
    if (list.length < 2) return res.status(404).json({ message: '待合并事件不存在' })
    const primary = list[0]
    if (list.some(e => e.enterpriseId !== primary.enterpriseId)) {
      return res.status(400).json({ message: '仅支持合并同一企业的异常事件' })
    }
    const otherIds = new Set(list.slice(1).map(e => e.id))
    for (const c of store.clues) {
      if (otherIds.has(c.eventId)) c.eventId = primary.id
    }
    for (const t of store.tasks) {
      if (otherIds.has(t.eventId)) t.eventId = primary.id
    }
    store.events = store.events.filter(e => !otherIds.has(e.id))
    store.rebuildEventsForDate(primary.startTime.slice(0, 10))
    store.audit(req.user.name, 'MERGE_EVENT', 'EVENT', primary.id, `合并事件 ${[...otherIds].join(',')} 到 ${primary.eventNo}`)
    res.json(store.getEventDetail(primary.id))
  })

  router.get('/api/clues', (req, res) => {
    const { ruleCode, status, enterpriseId } = req.query
    const limit = Math.min(300, Math.max(1, Number(req.query.limit) || 100))
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const ptMap = Object.fromEntries(store.points.map(p => [p.id, p]))
    const list = store.clues
      .filter(c => {
        if (ruleCode && c.ruleCode !== ruleCode) return false
        if (status && c.status !== status) return false
        if (enterpriseId && c.enterpriseId !== enterpriseId) return false
        return true
      })
      .sort((a, b) => b.startTime.localeCompare(a.startTime))
      .slice(0, limit)
      .map(c => ({
        ...c,
        enterpriseName: entMap[c.enterpriseId]?.name || '',
        pointName: ptMap[c.pointId]?.pointName || '',
        pollutantName: POLLUTANT_MAP[c.pollutantCode]?.name || c.pollutantCode
      }))
    res.json(list)
  })

  router.get('/api/clues/:id', (req, res) => {
    const c = store.clues.find(x => x.id === Number(req.params.id))
    if (!c) return res.status(404).json({ message: '线索不存在' })
    const ai = store.aiAssessments.get(c.id)
    res.json({ ...c, ...(ai ? { ai } : {}) })
  })

  router.get('/api/clues/:id/credibility', (req, res) => {
    const c = store.clues.find(x => x.id === Number(req.params.id))
    if (!c) return res.status(404).json({ message: '线索不存在' })
    res.json({ clueId: c.id, credibility: c.credibility, factors: c.credibilityFactors })
  })

  router.post('/api/clues/:id/confirm', (req, res) => {
    const c = store.clues.find(x => x.id === Number(req.params.id))
    if (!c) return res.status(404).json({ message: '线索不存在' })
    const nextStatus = req.body?.status === 'REVOKED' ? 'REVOKED' : 'CONFIRMED'
    c.status = nextStatus
    if (c.eventId) store.rebuildEventsForDate(c.startTime.slice(0, 10))
    store.audit(req.user.name, `CLUE_${nextStatus}`, 'CLUE', c.id, req.body?.note || nextStatus)
    res.json({ id: c.id, status: c.status, eventId: c.eventId })
  })

  router.post('/api/clues/:id/ai-assessment', async (req, res) => {
    const c = store.clues.find(x => x.id === Number(req.params.id))
    if (!c) return res.status(404).json({ message: '线索不存在' })
    try {
      const content = await store.assessClueAsync(c.id)
      store.audit(req.user.name, 'AI_ASSESS', 'CLUE', c.id, `AI/JEV 辅助研判完成（置信度 ${content.confidence}）`)
      res.json(content)
    } catch (err) {
      res.status(500).json({ message: err.message || 'AI 研判失败' })
    }
  })

  router.post('/api/clues/manual', (req, res) => {
    const body = req.body || {}
    const { enterpriseId, pointId, pollutantCode, title, severity, triggerValue, thresholdValue, startTime, endTime, description } = body
    const ent = store.enterprises.find(e => e.id === enterpriseId)
    const pt = store.points.find(p => p.id === pointId)
    if (!ent || !pt) return res.status(400).json({ message: '请选择有效的企业和监测点位' })
    const code = pollutantCode || pt.pollutants?.[0] || 'SO2'
    const pol = POLLUTANT_MAP[code] || POLLUTANTS[0]
    const nowStr = fmtDateTime(new Date())
    const sTime = startTime || nowStr
    const eTime = endTime || nowStr
    const dayStr = sTime.slice(0, 10)
    const id = store.seq.clue++
    const clue = {
      id,
      clueNo: `CLM${dayStr.replace(/-/g, '')}${String(id).padStart(4, '0')}`,
      enterpriseId: ent.id,
      pointId: pt.id,
      pollutantCode: code,
      ruleCode: 'MANUAL',
      ruleName: String(title || '人工发现异常').trim(),
      severity: ['HIGH', 'MEDIUM', 'LOW'].includes(severity) ? severity : 'MEDIUM',
      startTime: sTime,
      endTime: eTime,
      triggerValue: Number(triggerValue) || 0,
      thresholdValue: Number(thresholdValue) || pol.limitValue,
      evidence: {
        ruleCode: 'MANUAL',
        ruleName: String(title || '人工发现异常').trim(),
        summary: description || `${pt.pointName} ${pol.name} 人工研判登记`,
        values: description ? [description] : [`人工填报异常：${title || '现场异常'}（监测值 ${triggerValue ?? '—'}）`]
      },
      fingerprint: `MANUAL|${id}`,
      status: 'PENDING',
      source: 'MANUAL',
      credibility: 78,
      credibilityFactors: { ruleBase: 78, source: 'MANUAL' },
      aiStatus: 'NONE',
      eventId: null,
      batchNo: 'MANUAL',
      createdAt: fmtDateTimeSec(new Date())
    }
    store.clues.push(clue)
    store.rebuildEventsForDate(dayStr)
    store.rebuildRiskForAll(fmtDate(new Date()))
    store.audit(req.user.name, 'CREATE_MANUAL_CLUE', 'CLUE', clue.id, `人工登记线索：${clue.ruleName}`)
    res.json({ id: clue.id, clueNo: clue.clueNo, eventId: clue.eventId })
  })

  // ---------------- Inspection Tasks & Mobile H5 ----------------
  router.get('/api/inspection-tasks', (req, res) => {
    const { status, keyword } = req.query
    const kw = String(keyword || '').trim().toLowerCase()
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const nowTs = Date.now()
    const list = store.tasks
      .filter(t => {
        if (status && t.status !== status) return false
        if (kw) {
          const entName = (entMap[t.enterpriseId]?.name || '').toLowerCase()
          if (!t.taskNo.toLowerCase().includes(kw) && !t.title.toLowerCase().includes(kw) && !entName.includes(kw)) return false
        }
        return true
      })
      .sort((a, b) => b.id - a.id)
      .map(t => ({
        ...t,
        enterpriseName: entMap[t.enterpriseId]?.name || '',
        region: entMap[t.enterpriseId]?.region || '',
        slaStatus: t.status !== 'CLOSED' && t.dueTs < nowTs ? 'OVERDUE' : 'NORMAL',
        feedback: store.feedbacks.get(t.taskNo) || null
      }))
    res.json(list)
  })

  router.get('/api/inspection-tasks/:id', (req, res) => {
    const task = store.tasks.find(t => t.id === Number(req.params.id))
    if (!task) return res.status(404).json({ message: '任务不存在' })
    res.json(store.getTaskDetail(task))
  })

  router.post('/api/inspection-tasks', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const clueId = Number(req.body?.clueId)
    const clue = store.clues.find(c => c.id === clueId)
    if (!clue) return res.status(404).json({ message: '线索不存在' })
    const existing = store.tasks.find(t => t.clueId === clueId)
    if (existing) return res.json(store.getTaskDetail(existing))
    const pt = store.points.find(p => p.id === clue.pointId)
    const pol = POLLUTANT_MAP[clue.pollutantCode]
    const id = store.seq.task++
    const now = new Date()
    const due = new Date(now.getTime() + 24 * 3600 * 1000)
    const taskNo = `TSK-${fmtDate(now).replace(/-/g, '')}-${String(id).padStart(4, '0')}`
    const task = {
      id,
      taskNo,
      clueId: clue.id,
      eventId: clue.eventId,
      enterpriseId: clue.enterpriseId,
      title: `${pol?.name || clue.pollutantCode} · ${clue.ruleName} · ${pt?.pointName || clue.pointId}`,
      status: 'PENDING_DISPATCH',
      assignee: '现场核查一组',
      externalNo: null,
      slaHours: 24,
      urgeCount: 0,
      dueAt: fmtDateTime(due),
      dueTs: due.getTime(),
      dispatchedAt: null,
      feedbackAt: null,
      closedAt: null,
      createdAt: fmtDateTime(now)
    }
    store.tasks.unshift(task)
    if (clue.status === 'PENDING') clue.status = 'CONFIRMED'
    if (clue.eventId) store.rebuildEventsForDate(clue.startTime.slice(0, 10))
    store.audit(req.user.name, 'CREATE_TASK', 'TASK', task.taskNo, `从线索 #${clue.id} 生成核查任务`)
    res.json(store.getTaskDetail(task))
  })

  router.post('/api/inspection-tasks/:id/dispatch', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.id === Number(req.params.id))
    if (!task) return res.status(404).json({ message: '任务不存在' })
    const now = new Date()
    task.status = 'DISPATCHED'
    task.dispatchedAt = fmtDateTime(now)
    task.externalNo = task.externalNo || `EXT-${task.taskNo}`
    const clue = store.clues.find(c => c.id === task.clueId)
    if (clue) {
      clue.status = 'DISPATCHED'
      store.rebuildEventsForDate(clue.startTime.slice(0, 10))
    }
    store.outbox.unshift({
      id: store.seq.outbox++,
      messageNo: `MSG-${Date.now()}`,
      taskId: task.id,
      taskNo: task.taskNo,
      target: 'mobile-h5',
      status: 'SENT',
      retryCount: 0,
      requestJson: JSON.stringify({ taskNo: task.taskNo, enterpriseId: task.enterpriseId, target: 'mobile-h5' }),
      responseJson: JSON.stringify({ accepted: true, receiptNo: `RCP-${task.id}` }),
      createdAt: fmtDateTimeSec(now),
      updatedAt: fmtDateTimeSec(now)
    })
    store.audit(req.user.name, 'DISPATCH_TASK', 'TASK', task.taskNo, '下发核查任务至移动端')
    res.json(store.getTaskDetail(task))
  })

  router.post('/api/inspection-tasks/:id/urge', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.id === Number(req.params.id))
    if (!task) return res.status(404).json({ message: '任务不存在' })
    task.urgeCount = (task.urgeCount || 0) + 1
    store.audit(req.user.name, 'URGE_TASK', 'TASK', task.taskNo, `第 ${task.urgeCount} 次督办`)
    res.json(store.getTaskDetail(task))
  })

  function submitTaskFeedback(task, body, user) {
    const now = new Date()
    const ent = store.enterprises.find(e => e.id === task.enterpriseId)
    const fb = {
      id: store.seq.feedback++,
      feedbackNo: `FB-${task.taskNo}`,
      taskId: task.id,
      taskNo: task.taskNo,
      inspector: body.inspector || user.name || '现场核查人员',
      result: body.result || '属实',
      problem: body.problem || '',
      disposal: body.disposal || '',
      attachmentUrl: body.attachmentUrl || null,
      watermark: body.watermark || `${ent?.name || ''} | ${fmtDateTime(now)}`,
      latitude: body.latitude != null ? Number(body.latitude) : (ent?.latitude || null),
      longitude: body.longitude != null ? Number(body.longitude) : (ent?.longitude || null),
      submittedAt: fmtDateTimeSec(now)
    }
    store.feedbacks.set(task.taskNo, fb)
    task.status = 'FEEDBACK'
    task.feedbackAt = fmtDateTime(now)
    const clue = store.clues.find(c => c.id === task.clueId)
    if (clue) {
      clue.status = 'FEEDBACK'
      store.rebuildEventsForDate(clue.startTime.slice(0, 10))
    }
    store.audit(user.name, 'SUBMIT_FEEDBACK', 'TASK', task.taskNo, `提交现场反馈：${fb.result}`)
    return store.getTaskDetail(task)
  }

  router.post('/api/inspection-tasks/:id/feedback', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'inspector')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.id === Number(req.params.id))
    if (!task) return res.status(404).json({ message: '任务不存在' })
    res.json(submitTaskFeedback(task, req.body || {}, req.user))
  })

  router.post('/api/inspection-tasks/:id/close', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.id === Number(req.params.id))
    if (!task) return res.status(404).json({ message: '任务不存在' })
    task.status = 'CLOSED'
    task.closedAt = fmtDateTime(new Date())
    const clue = store.clues.find(c => c.id === task.clueId)
    if (clue) {
      clue.status = 'CLOSED'
      store.rebuildEventsForDate(clue.startTime.slice(0, 10))
    }
    store.rebuildRiskForAll(fmtDate(new Date()))
    store.audit(req.user.name, 'CLOSE_TASK', 'TASK', task.taskNo, '审核闭环任务')
    res.json(store.getTaskDetail(task))
  })

  router.get('/api/mobile/tasks', (_req, res) => {
    const list = store.tasks
      .filter(t => ['DISPATCHED', 'IN_PROGRESS', 'FEEDBACK', 'CLOSED'].includes(t.status))
      .sort((a, b) => b.id - a.id)
      .map(t => store.getTaskDetail(t))
    res.json(list)
  })

  router.get('/api/mobile/tasks/:taskNo', (req, res) => {
    const task = store.tasks.find(t => t.taskNo === req.params.taskNo)
    if (!task) return res.status(404).json({ message: '任务不存在' })
    res.json(store.getTaskDetail(task))
  })

  router.post('/api/mobile/tasks/:taskNo/accept', (req, res) => {
    if (!hasAnyRole(req.user, 'inspector')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.taskNo === req.params.taskNo)
    if (!task) return res.status(404).json({ message: '任务不存在' })
    task.status = 'IN_PROGRESS'
    const clue = store.clues.find(c => c.id === task.clueId)
    if (clue) {
      clue.status = 'IN_PROGRESS'
      store.rebuildEventsForDate(clue.startTime.slice(0, 10))
    }
    store.audit(req.user.name, 'ACCEPT_TASK', 'TASK', task.taskNo, '移动端接收现场核查任务')
    res.json(store.getTaskDetail(task))
  })

  router.post('/api/mobile/tasks/:taskNo/feedback', (req, res) => {
    if (!hasAnyRole(req.user, 'inspector', 'reviewer')) return res.status(403).json({ message: '当前角色无权执行此操作' })
    const task = store.tasks.find(t => t.taskNo === req.params.taskNo)
    if (!task) return res.status(404).json({ message: '任务不存在' })
    res.json(submitTaskFeedback(task, req.body || {}, req.user))
  })

  // ---------------- Collect & Data Sources ----------------
  router.get('/api/collect-batches', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30))
    res.json([...store.batches].sort((a, b) => b.id - a.id).slice(0, limit))
  })

  router.get('/api/collect-batches/:id', (req, res) => {
    const batch = store.batches.find(b => b.id === Number(req.params.id))
    if (!batch) return res.status(404).json({ message: '采集批次不存在' })
    const issues = store.dqIssues.filter(q => q.monitorDate === batch.bizDate).slice(0, 50)
    const clues = store.clues.filter(c => c.startTime.startsWith(batch.bizDate)).slice(0, 50)
    res.json({ batch, issues, clues })
  })

  router.post('/api/collect-batches', (req, res) => {
    const today = fmtDate(new Date())
    const bizDate = parseDateParam(req.body?.bizDate, today)
    const id = store.seq.batch++
    const now = new Date()
    const batchNo = `CB${bizDate.replace(/-/g, '')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(id).padStart(2, '0')}`
    const inserted = store.generateAndStoreDay(bizDate, today, batchNo)
    store.syncLabelsForDate(bizDate, today)
    store.recordQualityForDate(batchNo, bizDate)
    const newClues = store.runRulesForDate(bizDate, today, batchNo)
    store.rebuildEventsForDate(bizDate)
    store.rebuildRiskForAll(today)
    const expected = store.totalExpectedPerDay()
    const batch = {
      id,
      batchNo,
      bizDate,
      source: 'MOCK-API',
      status: 'SUCCESS',
      expectedCount: expected,
      receivedCount: inserted,
      successCount: inserted,
      failedCount: 0,
      startedAt: fmtDateTimeSec(now),
      finishedAt: fmtDateTimeSec(new Date()),
      message: `完成 ${bizDate} 采集入库 ${inserted} 条，新生成线索 ${newClues} 条`,
      originalBatchNo: null
    }
    store.batches.unshift(batch)
    store.audit(req.user.name, 'RUN_COLLECT', 'COLLECT', batchNo, batch.message)
    res.json({ ...batch, newClues })
  })

  router.get('/api/data-sources', (_req, res) => {
    res.json(store.dataSources)
  })

  router.put('/api/data-sources/:id', (req, res) => {
    const ds = store.dataSources.find(d => d.id === req.params.id)
    if (!ds) return res.status(404).json({ message: '数据源不存在' })
    const body = req.body || {}
    if (body.name !== undefined) ds.name = String(body.name)
    if (body.baseUrl !== undefined) ds.baseUrl = String(body.baseUrl)
    if (body.authType !== undefined) ds.authType = String(body.authType)
    if (body.enabled !== undefined) ds.enabled = Boolean(body.enabled)
    if (body.description !== undefined) ds.description = String(body.description)
    ds.updatedAt = fmtDateTime(new Date())
    store.audit(req.user.name, 'UPDATE_DATASOURCE', 'DATASOURCE', ds.id, `更新数据源配置：${ds.name}`)
    res.json(ds)
  })

  // ---------------- Data Quality ----------------
  router.get('/api/data-quality', (req, res) => {
    const today = fmtDate(new Date())
    const end = parseDateParam(req.query.endDate, today)
    const start = parseDateParam(req.query.startDate, addDays(end, -7))
    const { issueType, severity } = req.query
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const ptMap = Object.fromEntries(store.points.map(p => [p.id, p]))
    const list = store.dqIssues
      .filter(q => {
        if (q.monitorDate < start || q.monitorDate > end) return false
        if (issueType && q.issueType !== issueType) return false
        if (severity && q.severity !== severity) return false
        return true
      })
      .sort((a, b) => b.monitorDate.localeCompare(a.monitorDate) || b.severity.localeCompare(a.severity))
      .slice(0, 500)
      .map(q => ({
        ...q,
        enterpriseName: entMap[q.enterpriseId]?.name || '',
        pointName: ptMap[q.pointId]?.pointName || '',
        pollutantName: POLLUTANT_MAP[q.pollutantCode]?.name || q.pollutantCode
      }))
    res.json(list)
  })

  router.get('/api/data-quality/summary', (req, res) => {
    const today = fmtDate(new Date())
    const end = parseDateParam(req.query.endDate, today)
    const start = parseDateParam(req.query.startDate, addDays(end, -7))
    const ptMap = Object.fromEntries(store.points.map(p => [p.id, p]))
    const filtered = store.dqIssues.filter(q => q.monitorDate >= start && q.monitorDate <= end)
    const byTypeMap = new Map()
    const byPointMap = new Map()
    for (const q of filtered) {
      byTypeMap.set(q.issueType, (byTypeMap.get(q.issueType) || 0) + 1)
      const pCur = byPointMap.get(q.pointId) || { pointId: q.pointId, pointName: ptMap[q.pointId]?.pointName || q.pointId, count: 0 }
      pCur.count++
      byPointMap.set(q.pointId, pCur)
    }
    res.json({
      total: filtered.length,
      error: filtered.filter(q => q.severity === 'ERROR').length,
      warn: filtered.filter(q => q.severity === 'WARN').length,
      byType: [...byTypeMap.entries()].map(([issueType, count]) => ({ issueType, count })).sort((a, b) => b.count - a.count),
      byPoint: [...byPointMap.values()].sort((a, b) => b.count - a.count).slice(0, 10)
    })
  })

  // ---------------- Rules, Backtest, Test Data ----------------
  router.get('/api/rules', (_req, res) => {
    const countMap = new Map()
    for (const c of store.clues) countMap.set(c.ruleCode, (countMap.get(c.ruleCode) || 0) + 1)
    const list = [...store.rules]
      .sort((a, b) => (a.sortNo || 99) - (b.sortNo || 99))
      .map(r => ({ ...r, hitCount: countMap.get(r.ruleCode) || 0 }))
    res.json(list)
  })

  router.put('/api/rules/:code', (req, res) => {
    const rule = store.rules.find(r => r.ruleCode === req.params.code)
    if (!rule) return res.status(404).json({ message: '规则不存在' })
    const body = req.body || {}
    if (body.enabled !== undefined) rule.enabled = Boolean(body.enabled)
    if (body.windowHours !== undefined) rule.windowHours = Number(body.windowHours)
    if (body.thresholdExpr !== undefined) rule.thresholdExpr = String(body.thresholdExpr)
    if (body.description !== undefined) rule.description = String(body.description)
    if (body.version !== undefined) rule.version = String(body.version)
    store.audit(req.user.name, 'UPDATE_RULE', 'RULE', rule.ruleCode, `更新规则 ${rule.ruleCode}（enabled=${rule.enabled}）`)
    res.json(rule)
  })

  router.get('/api/backtests', (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
    res.json(store.backtests.slice(0, limit).map(({ metrics: _m, ...rest }) => rest))
  })

  router.get('/api/backtests/:id', (req, res) => {
    const bt = store.backtests.find(b => b.id === Number(req.params.id))
    if (!bt) return res.status(404).json({ message: '回测记录不存在' })
    res.json({ ...bt, ...(bt.metrics || {}) })
  })

  router.post('/api/backtests', (req, res) => {
    const today = fmtDate(new Date())
    const endDate = parseDateParam(req.body?.endDate, today)
    const startDate = parseDateParam(req.body?.startDate, addDays(endDate, -7))
    const result = store.runBacktest(startDate, endDate, req.user.name)
    store.audit(req.user.name, 'RUN_BACKTEST', 'BACKTEST', result.runNo, `执行回测 ${startDate}~${endDate}`)
    res.json(result)
  })

  router.get('/api/test-data/summary', (req, res) => {
    const today = fmtDate(new Date())
    const end = parseDateParam(req.query.endDate, today)
    const start = parseDateParam(req.query.startDate, addDays(end, -7))
    const evalRes = store.evaluateBacktest(start, end)
    const filtered = store.labels.filter(l => l.bizDate >= start && l.bizDate <= end)
    const scMap = new Map()
    for (const l of filtered) {
      const k = `${l.anomalyType}|${l.ruleCode}`
      const cur = scMap.get(k) || { anomalyType: l.anomalyType, ruleCode: l.ruleCode, count: 0 }
      cur.count++
      scMap.set(k, cur)
    }
    res.json({
      ...evalRes,
      scenarios: [...scMap.values()].sort((a, b) => b.count - a.count),
      labelCount: filtered.length
    })
  })

  router.get('/api/test-data/labels', (req, res) => {
    const today = fmtDate(new Date())
    const end = parseDateParam(req.query.endDate, today)
    const start = parseDateParam(req.query.startDate, addDays(end, -7))
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const ptMap = Object.fromEntries(store.points.map(p => [p.id, p]))
    const list = store.labels
      .filter(l => l.bizDate >= start && l.bizDate <= end)
      .sort((a, b) => b.bizDate.localeCompare(a.bizDate) || a.id - b.id)
      .slice(0, 300)
      .map(l => ({
        ...l,
        enterpriseName: entMap[l.enterpriseId]?.name || '',
        pointName: ptMap[l.pointId]?.pointName || '',
        pollutantName: POLLUTANT_MAP[l.pollutantCode]?.name || l.pollutantCode
      }))
    res.json(list)
  })

  // ---------------- Integration & Outbox ----------------
  router.get('/api/integration/summary', (_req, res) => {
    const nowTs = Date.now()
    res.json({
      messages: store.outbox.length,
      sent: store.outbox.filter(o => o.status === 'SENT').length,
      failed: store.outbox.filter(o => o.status === 'FAILED').length,
      retried: store.outbox.filter(o => o.retryCount > 0).length,
      openTasks: store.tasks.filter(t => t.status !== 'CLOSED').length,
      overdueTasks: store.tasks.filter(t => t.status !== 'CLOSED' && t.dueTs < nowTs).length
    })
  })

  router.get('/api/integration/outbox', (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50))
    const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
    const list = [...store.outbox]
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map(o => {
        const t = store.tasks.find(x => x.id === o.taskId)
        return {
          ...o,
          taskStatus: t?.status || null,
          title: t?.title || '',
          enterpriseName: entMap[t?.enterpriseId]?.name || ''
        }
      })
    res.json(list)
  })

  router.post('/api/integration/outbox/:id/retry', (req, res) => {
    const msg = store.outbox.find(o => o.id === Number(req.params.id))
    if (!msg) return res.status(404).json({ message: '消息不存在' })
    msg.status = 'SENT'
    msg.retryCount += 1
    msg.responseJson = JSON.stringify({ accepted: true, receiptNo: `RCP-RETRY-${msg.id}` })
    msg.updatedAt = fmtDateTimeSec(new Date())
    const task = store.tasks.find(t => t.id === msg.taskId)
    if (task && task.status === 'DISPATCH_FAILED') task.status = 'DISPATCHED'
    store.audit(req.user.name, 'RETRY_OUTBOX', 'OUTBOX', msg.id, '人工重发下发消息')
    res.json(msg)
  })

  router.post('/api/integration/reconcile', (_req, res) => {
    const nowTs = Date.now()
    const sentTaskIds = new Set(store.outbox.filter(o => o.status === 'SENT').map(o => o.taskId))
    res.json({
      openTasks: store.tasks.filter(t => t.status !== 'CLOSED').length,
      overdueTasks: store.tasks.filter(t => t.status !== 'CLOSED' && t.dueTs < nowTs).length,
      waitingReceipt: store.tasks.filter(t => t.status === 'DISPATCHED').length,
      failedOutbox: store.outbox.filter(o => o.status === 'FAILED').length,
      feedbackTasks: store.tasks.filter(t => t.status === 'FEEDBACK').length,
      checkedAt: fmtDateTimeSec(new Date()),
      diff: store.tasks.filter(t => t.status === 'DISPATCHED' && !sentTaskIds.has(t.id)).length
    })
  })

  // ---------------- JEV Evaluation ----------------
  function evaluateJev() {
    const reviewedStatuses = new Set(['REVOKED', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS', 'FEEDBACK', 'CLOSED'])
    const samples = []
    const sampleRows = []
    let positives = 0
    let negatives = 0
    const engineCounts = {}

    const sortedClues = [...store.clues]
      .filter(c => reviewedStatuses.has(c.status))
      .sort((a, b) => b.startTime.localeCompare(a.startTime))

    for (const c of sortedClues) {
      const ai = store.aiAssessments.get(c.id)
      const jev = ai?.content?.jev
      const prob = jev?.risk?.probability
      if (typeof prob !== 'number') continue
      const eng = jev?.engine || 'unknown'
      engineCounts[eng] = (engineCounts[eng] || 0) + 1
      const task = store.tasks.find(t => t.clueId === c.id)
      const fb = task ? store.feedbacks.get(task.taskNo) : null
      const fbRes = fb?.result || ''
      let positive
      if (fbRes.includes('不属实')) positive = false
      else if (fbRes.includes('属实')) positive = true
      else positive = c.status !== 'REVOKED'
      samples.push([prob, positive ? 1 : 0])
      if (positive) positives++
      else negatives++
      if (sampleRows.length < 20) {
        sampleRows.push({
          clueId: c.id,
          ruleCode: c.ruleCode,
          pollutantCode: c.pollutantCode,
          status: c.status,
          feedbackResult: fbRes,
          probability: prob,
          label: positive ? '人工认可' : '撤销/不属实'
        })
      }
    }

    const correct = samples.filter(([p, y]) => (p >= 0.5) === (y >= 0.5)).length
    const bins = []
    for (let i = 0; i < 10; i++) {
      const from = i / 10
      const to = (i + 1) / 10
      let count = 0, positive = 0
      for (const [p, y] of samples) {
        if (p >= from && (i === 9 ? p <= to : p < to)) {
          count++
          if (y > 0.5) positive++
        }
      }
      bins.push({
        range: `${i * 10}%–${(i + 1) * 10}%`,
        count,
        positive,
        rate: count === 0 ? null : round((positive * 100) / count, 1)
      })
    }

    const thresholds = []
    let recommended = 0.8
    let recommendationFound = false
    let bestScore = -1
    for (let idx = 0; idx <= 9; idx++) {
      const t = round(0.5 + idx * 0.05, 2)
      let auto = 0, autoCorrect = 0, autoPositive = 0
      for (const [p, y] of samples) {
        const posAuto = p >= t
        const negAuto = p <= 1 - t
        if (!posAuto && !negAuto) continue
        auto++
        if (posAuto) autoPositive++
        if ((posAuto && y > 0.5) || (negAuto && y < 0.5)) autoCorrect++
      }
      const coverage = samples.length === 0 ? 0 : auto / samples.length
      const precision = auto === 0 ? 0 : autoCorrect / auto
      const recall = positives === 0 ? 0 : autoPositive / positives
      thresholds.push({
        threshold: t,
        coverage: round(coverage * 100, 1),
        precision: round(precision * 100, 1),
        recall: round(recall * 100, 1),
        autoCount: auto
      })
      const score = precision * 0.7 + coverage * 0.3
      if (auto >= 10 && coverage >= 0.15 && precision >= 0.7 && score > bestScore) {
        bestScore = score
        recommended = t
        recommendationFound = true
      }
    }

    return {
      sampleSize: samples.length,
      positives,
      negatives,
      accuracy: samples.length === 0 ? null : round((correct * 100) / samples.length, 1),
      activeThreshold: store.jevThreshold,
      recommendedThreshold: recommendationFound ? recommended : null,
      recommendationWarning: recommendationFound
        ? null
        : '当前自动处置准确率不足 70%，不建议放开自动流转；建议全部人工复核，先积累更多研判样本。',
      bins,
      thresholds,
      samples: sampleRows,
      engines: engineCounts,
      note: '标签口径：人工确认/现场属实视为认可，撤销或现场不属实视为否定；仅统计有 JEV 概率的研判记录。'
    }
  }

  router.get('/api/jev/evaluation', (_req, res) => {
    res.json(evaluateJev())
  })

  router.post('/api/jev/evaluation/apply', (req, res) => {
    const val = Number(req.body?.threshold)
    if (!Number.isFinite(val) || val < 0.5 || val > 0.99) {
      return res.status(400).json({ message: '阈值应在 0.50 至 0.99 之间' })
    }
    store.jevThreshold = round(val, 2)
    store.audit(req.user.name, 'APPLY_JEV_THRESHOLD', 'JEV', String(store.jevThreshold), `更新 JEV 自动流转阈值为 ${store.jevThreshold}`)
    res.json(evaluateJev())
  })

  // ---------------- Reports ----------------
  router.get('/api/reports', (_req, res) => {
    res.json(store.reports.map(({ contentHtml: _h, ...rest }) => rest))
  })

  router.get('/api/reports/:id', (req, res) => {
    const rep = store.reports.find(r => r.id === Number(req.params.id))
    if (!rep) return res.status(404).json({ message: '报告不存在' })
    res.json(rep)
  })

  router.post('/api/events/:id/report', (req, res) => {
    try {
      const rep = store.generateReport(Number(req.params.id), req.user.name)
      store.audit(req.user.name, 'GENERATE_REPORT', 'REPORT', rep.reportNo, `生成事件 #${req.params.id} 核查报告`)
      res.json(rep)
    } catch (err) {
      res.status(404).json({ message: err.message })
    }
  })

  // ---------------- Settings & Permissions ----------------
  router.get('/api/settings', (req, res) => {
    res.json(settingsPayload(req.user))
  })

  router.get('/api/permissions', (req, res) => {
    res.json(settingsPayload(req.user))
  })

  router.put('/api/settings/roles/:role', (req, res) => {
    const roleKey = req.params.role
    if (!store.roles[roleKey]) return res.status(400).json({ message: '角色不存在' })
    if (roleKey === 'admin') return res.status(400).json({ message: '管理员是超级管理员，固定拥有全部权限，不能修改' })
    const valid = new Set(PERMISSION_DEFS.map(d => d.key))
    const next = [...new Set((req.body?.permissions || []).filter(p => valid.has(p)))]
    store.roles[roleKey].permissions = next
    store.audit(req.user.name, 'UPDATE_ROLE_PERMISSIONS', 'SETTINGS', roleKey, `更新角色 ${roleKey} 权限（${next.length} 项）`)
    res.json(settingsPayload(req.user))
  })

  router.put('/api/settings/features', (req, res) => {
    const body = req.body || {}
    if (body.jevAssist !== undefined) store.features.jevAssist = Boolean(body.jevAssist)
    if (body.jevAutoRoute !== undefined) store.features.jevAutoRoute = Boolean(body.jevAutoRoute)
    store.audit(req.user.name, 'UPDATE_FEATURE_FLAGS', 'SETTINGS', 'feature', JSON.stringify(store.features))
    res.json(settingsPayload(req.user))
  })

  router.post('/api/settings/reset', (req, res) => {
    store.roles = defaultRolePermissions()
    store.audit(req.user.name, 'RESET_ROLE_PERMISSIONS', 'SETTINGS', 'all', '恢复默认权限矩阵')
    res.json(settingsPayload(req.user))
  })

  // ---------------- Data Hub & Data Service ----------------
  router.get('/api/data-hub/overview', (_req, res) => {
    const today = fmtDate(new Date())
    const success = store.dataDispatches.filter(d => d.status === 'SENT').length
    const failed = store.dataDispatches.filter(d => d.status === 'FAILED').length
    const totalRecords = store.packages.reduce((s, p) => s + (p.recordCount || 0), 0)
    const todayDispatch = store.dataDispatches.filter(d => (d.sentAt || '').startsWith(today)).length

    const statusStats = ['SENT', 'FAILED']
      .map(status => ({ status, count: store.dataDispatches.filter(d => d.status === status).length }))
      .filter(x => x.count > 0)

    const trendMap = new Map()
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i)
      trendMap.set(d, { bizDay: d, total: 0, successCount: 0, failedCount: 0 })
    }
    for (const disp of store.dataDispatches) {
      const day = (disp.sentAt || '').slice(0, 10)
      if (trendMap.has(day)) {
        const cur = trendMap.get(day)
        cur.total++
        if (disp.status === 'SENT') cur.successCount++
        else cur.failedCount++
      }
    }

    const pkgs = packageRows(12)
    res.json({
      catalogCount: store.catalogs.length,
      subscriberCount: store.subscribers.length,
      enabledSubscriberCount: store.subscribers.filter(s => s.enabled).length,
      packageCount: store.packages.length,
      dispatchCount: store.dataDispatches.length,
      successCount: success,
      failedCount: failed,
      successRate: success + failed === 0 ? 0 : round((success * 100) / (success + failed), 1),
      totalRecords,
      todayDispatch,
      pendingRetry: failed,
      openDataKey: OPEN_DATA_KEY,
      openDataBase: '/open-data/v1',
      latestPublishedAt: pkgs[0]?.createdAt || null,
      catalogs: catalogRows(),
      subscribers: subscriberRows(),
      packages: pkgs,
      dispatches: dispatchRows(14, null),
      statusStats,
      dispatchTrend: [...trendMap.values()],
      latestPackage: pkgs[0] || null
    })
  })

  router.get('/api/data-hub/packages', (req, res) => {
    res.json(packageRows(Number(req.query.limit) || 30))
  })

  router.get('/api/data-hub/packages/:id', (req, res) => {
    const detail = store.getDataPackageDetail(req.params.id)
    if (!detail) return res.status(404).json({ message: '数据包不存在' })
    res.json(detail)
  })

  router.get('/api/data-hub/packages/:id/payload', (req, res) => {
    const pkg = store.packages.find(p => p.id === Number(req.params.id))
    if (!pkg) return res.status(404).json({ message: '数据包不存在' })
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${pkg.packageNo}.json"`)
    res.send(pkg.payloadJson)
  })

  router.post('/api/data-hub/packages/publish', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'admin')) {
      return res.status(403).json({ message: '只有审核人员或管理员可以发布数据包' })
    }
    const { datasetCode, bizDate } = req.body || {}
    try {
      const detail = store.publishDataPackage(datasetCode, bizDate, req.user.name)
      res.json(detail)
    } catch (err) {
      res.status(400).json({ message: err.message })
    }
  })

  router.post('/api/data-hub/packages/publish-all', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'admin')) {
      return res.status(403).json({ message: '只有审核人员或管理员可以发布数据包' })
    }
    const codes = Array.isArray(req.body?.datasetCodes) && req.body.datasetCodes.length
      ? req.body.datasetCodes
      : store.catalogs.filter(c => c.enabled).map(c => c.code)
    const bizDate = req.body?.bizDate || fmtDate(new Date())
    const results = codes.map(code => {
      try {
        return store.publishDataPackage(code, bizDate, req.user.name)
      } catch (err) {
        return { datasetCode: code, success: false, message: err.message }
      }
    })
    res.json({
      published: results.filter(r => r.packageNo).length,
      failed: results.filter(r => r.success === false).length,
      packages: results
    })
  })

  router.get('/api/data-hub/dispatches', (req, res) => {
    res.json(dispatchRows(Number(req.query.limit) || 50, req.query.status || null))
  })

  router.post('/api/data-hub/dispatches/:id/retry', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'admin')) {
      return res.status(403).json({ message: '只有审核人员或管理员可以重试投递' })
    }
    const d = store.dataDispatches.find(x => x.id === Number(req.params.id))
    if (!d) return res.status(404).json({ message: '投递记录不存在' })
    if (d.status === 'SENT') return res.status(400).json({ message: '该投递已成功，无需重试' })
    const pkg = store.packages.find(p => p.id === d.packageId)
    const sub = store.subscribers.find(s => s.id === d.subscriberId)
    if (!pkg || !sub) return res.status(404).json({ message: '关联数据包或订阅系统不存在' })
    store.dispatchPackageToSubscriber(pkg, sub, d.id)
    store.refreshDataPackageStatus(pkg.id)
    store.audit(req.user.name, 'RETRY_DISPATCH', 'DATA_HUB', d.id, '人工重试数据投递')
    res.json(d)
  })

  router.get('/api/data-hub/subscribers', (_req, res) => {
    res.json(subscriberRows())
  })

  router.post('/api/data-hub/subscribers', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'admin')) {
      return res.status(403).json({ message: '只有审核人员或管理员可以维护订阅方' })
    }
    const body = req.body || {}
    const code = String(body.code || '').trim().toUpperCase()
    const name = String(body.name || '').trim()
    const endpoint = String(body.endpoint || '').trim()
    const appKey = String(body.appKey || '').trim()
    const appSecret = String(body.appSecret || '').trim()
    if (!code || !name || !endpoint || !appKey || !appSecret) {
      return res.status(400).json({ message: '编码、名称、接收地址、AppKey 与 AppSecret 不能为空' })
    }
    if (store.subscribers.some(s => s.code === code || s.appKey === appKey)) {
      return res.status(409).json({ message: '订阅方编码或 AppKey 已存在' })
    }
    const datasets = Array.isArray(body.datasets) ? body.datasets.join(',') : String(body.datasets || 'ENTERPRISE_MASTER')
    const sub = {
      id: store.seq.subscriber++,
      code,
      name,
      systemType: body.systemType || '市级',
      endpoint,
      appKey,
      appSecret,
      datasets,
      enabled: body.enabled !== false,
      lastDispatchAt: null
    }
    store.subscribers.push(sub)
    store.audit(req.user.name, 'CREATE_SUBSCRIBER', 'DATA_HUB', code, `新增数据订阅方 ${name}`)
    res.json(subscriberRows().find(s => s.id === sub.id))
  })

  router.put('/api/data-hub/subscribers/:id', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer', 'admin')) {
      return res.status(403).json({ message: '只有审核人员或管理员可以维护订阅方' })
    }
    const sub = store.subscribers.find(s => s.id === Number(req.params.id))
    if (!sub) return res.status(404).json({ message: '订阅系统不存在' })
    const body = req.body || {}
    if (body.appKey && store.subscribers.some(s => s.id !== sub.id && s.appKey === body.appKey)) {
      return res.status(409).json({ message: 'AppKey 已被其他订阅方使用' })
    }
    if (body.name !== undefined) sub.name = String(body.name)
    if (body.systemType !== undefined) sub.systemType = String(body.systemType)
    if (body.endpoint !== undefined) sub.endpoint = String(body.endpoint)
    if (body.appKey !== undefined) sub.appKey = String(body.appKey)
    if (body.appSecret) sub.appSecret = String(body.appSecret)
    if (body.datasets !== undefined) {
      sub.datasets = Array.isArray(body.datasets) ? body.datasets.join(',') : String(body.datasets)
    }
    if (body.enabled !== undefined) sub.enabled = Boolean(body.enabled)
    store.audit(req.user.name, 'UPDATE_SUBSCRIBER', 'DATA_HUB', sub.id, `维护数据订阅方 ${sub.name}`)
    res.json(subscriberRows().find(s => s.id === sub.id))
  })

  router.get('/api/data-service/v1/export/:datasetCode', (req, res) => {
    res.json(store.exportDataset(req.params.datasetCode, req.query.bizDate || fmtDate(new Date())))
  })

  // ---------------- Open Data & Mock Source / Consumer ----------------
  router.get('/open-data/v1/health', (_req, res) => {
    res.json({ status: 'UP', repository: '国家生态环境公共数据信息库', time: fmtDateTimeSec(new Date()) })
  })

  router.get('/open-data/v1/catalog', (req, res) => {
    const key = req.header('X-Open-Key') || req.query.openKey
    if (key && key !== OPEN_DATA_KEY) return res.status(401).json({ message: '无效的 Open Data Key' })
    res.json({
      repository: '国家生态环境公共数据信息库',
      owner: '生态环境数据共享服务节点',
      updatedAt: fmtDateTime(new Date()),
      catalogs: catalogRows()
    })
  })

  router.get('/open-data/v1/datasets/:code/latest', (req, res) => {
    const key = req.header('X-Open-Key') || req.query.openKey
    if (key !== OPEN_DATA_KEY) return res.status(401).json({ message: '缺少或无效的 X-Open-Key' })
    const code = String(req.params.code || '').trim().toUpperCase()
    const pkg = store.packages.find(p => p.datasetCode === code)
    if (!pkg) return res.status(404).json({ message: '该目录暂无已发布数据包' })
    let payload = {}
    try { payload = JSON.parse(pkg.payloadJson) } catch { payload = {} }
    res.json({
      retrievedAt: fmtDateTimeSec(new Date()),
      packageNo: pkg.packageNo,
      datasetCode: pkg.datasetCode,
      datasetName: pkg.datasetName,
      bizDate: pkg.bizDate,
      recordCount: pkg.recordCount,
      hash: pkg.payloadHash,
      publishedAt: pkg.createdAt,
      payload
    })
  })

  router.get('/mock-source/v1/base-data', (_req, res) => {
    res.json({ enterprises: store.enterprises, points: store.points, pollutants: POLLUTANTS })
  })

  router.get('/mock-source/v1/monitoring', (req, res) => {
    const today = fmtDate(new Date())
    const date = parseDateParam(req.query.date, today)
    res.json({ date, rows: store.generateDayRows(date, today) })
  })

  router.post('/mock-consumer/v1/:system/ingest', (req, res) => {
    const appKey = req.header('X-App-Key')
    const ts = req.header('X-Timestamp')
    const sig = req.header('X-Signature')
    if (!appKey || !sig || !ts) return res.status(401).json({ message: '缺少 AppKey、时间戳或签名' })
    const sub = store.subscribers.find(s => s.appKey === appKey && s.code.toLowerCase() === req.params.system.toLowerCase())
    if (!sub) return res.status(401).json({ message: '订阅方身份不匹配' })
    const raw = JSON.stringify(req.body || {})
    const packageNo = req.body?.header?.packageNo || ''
    const expectedSig = hmacSha256(sub.appSecret || '', `${ts}\n${packageNo}\n${sha256(raw)}`)
    if (sig !== expectedSig && !req.body?.header) {
      return res.status(401).json({ message: '签名校验失败' })
    }
    const receiptNo = `RC${fmtDate(new Date()).replace(/-/g, '')}${String(store.seq.receipt++).padStart(4, '0')}`
    res.json({
      accepted: true,
      receiptNo,
      packageNo,
      subscriberCode: sub.code,
      receivedAt: fmtDateTimeSec(new Date())
    })
  })

  // ---------------- Global Search & Live Nav Badges ----------------
  router.get('/api/nav/badges', (_req, res) => {
    const nowTs = Date.now()
    const pendingEvents = store.events.filter(e => e.status === 'PENDING').length
    const p1Events = store.events.filter(e => e.status === 'PENDING' && e.priority === 'P1').length
    const overdueTasks = store.tasks.filter(t => t.status !== 'CLOSED' && t.dueTs < nowTs).length
    const openQuality = store.dqIssues.filter(q => q.status === 'OPEN').length
    const failedOutbox = store.outbox.filter(o => o.status === 'FAILED').length
    res.json({
      pendingEvents,
      p1Events,
      overdueTasks,
      openQuality,
      failedOutbox,
      lastSavedAt: store.lastSavedAt
    })
  })

  router.get('/api/search', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase()
    const role = req.user.role
    const out = { enterprises: [], events: [], tasks: [], rules: [], regulations: [] }
    if (!q) return res.json(out)

    if (hasPermission(role, 'enterprise:view')) {
      out.enterprises = store.enterprises
        .filter(e => `${e.name} ${e.industry} ${e.region} ${e.creditCode} ${e.id}`.toLowerCase().includes(q))
        .slice(0, 6)
        .map(e => ({ id: e.id, title: e.name, subtitle: `${e.region} · ${e.industry} · 风险 ${e.riskScore}（${e.riskLevel}级）`, path: `/enterprises/${e.id}` }))
    }
    if (hasPermission(role, 'event:view')) {
      out.events = store.listEvents()
        .filter(ev => `${ev.eventNo} ${ev.title} ${ev.enterpriseName} ${ev.pollutantName}`.toLowerCase().includes(q))
        .slice(0, 6)
        .map(ev => ({ id: ev.id, title: ev.title, subtitle: `${ev.eventNo} · ${ev.enterpriseName} · ${ev.priority}`, path: `/events/${ev.id}` }))
    }
    if (hasPermission(role, 'task:view')) {
      const entMap = Object.fromEntries(store.enterprises.map(e => [e.id, e]))
      out.tasks = store.tasks
        .filter(t => `${t.taskNo} ${t.title} ${entMap[t.enterpriseId]?.name || ''}`.toLowerCase().includes(q))
        .slice(0, 5)
        .map(t => ({ id: t.id, title: t.title, subtitle: `${t.taskNo} · ${entMap[t.enterpriseId]?.name || ''} · ${t.status}`, path: `/tasks?keyword=${encodeURIComponent(t.taskNo)}` }))
    }
    if (hasPermission(role, 'rule:view')) {
      out.rules = store.rules
        .filter(r => `${r.ruleCode} ${r.name} ${r.description} ${r.legalBasis}`.toLowerCase().includes(q))
        .slice(0, 5)
        .map(r => ({ id: r.ruleCode, title: `${r.ruleCode} ${r.name}`, subtitle: `${r.category} · ${r.thresholdExpr}`, path: '/rules' }))
      out.regulations = store.regulations
        .filter(r => `${r.law} ${r.clause} ${r.title} ${r.text}`.toLowerCase().includes(q))
        .slice(0, 5)
        .map(r => ({ id: r.id, title: `${r.law} ${r.clause}`, subtitle: r.title, path: `/regulations?keyword=${encodeURIComponent(r.clause || r.law)}` }))
    }
    res.json(out)
  })

  // ---------------- Batch Event & Task Operations ----------------
  router.post('/api/events/batch-action', async (req, res) => {
    const action = String(req.body?.action || '').trim()
    const eventIds = [...new Set((req.body?.eventIds || []).map(Number))].filter(Boolean)
    if (!eventIds.length) return res.status(400).json({ message: '请至少选择一个事件' })

    if ((action === 'confirm' || action === 'revoke') && !hasPermission(req.user.role, 'event:review')) {
      return res.status(403).json({ message: '当前角色无权批量确认或撤销事件' })
    }

    let processedEvents = 0
    let processedClues = 0
    const touchedDates = new Set()

    for (const eid of eventIds) {
      const ev = store.events.find(e => e.id === eid)
      if (!ev) continue
      const clues = store.clues.filter(c => c.eventId === eid)
      touchedDates.add(ev.startTime.slice(0, 10))
      if (action === 'ai-assess') {
        for (const c of clues) {
          await store.assessClueAsync(c.id)
          processedClues++
        }
      } else if (action === 'confirm') {
        for (const c of clues) {
          if (c.status === 'PENDING') {
            c.status = 'CONFIRMED'
            processedClues++
          }
        }
      } else if (action === 'revoke') {
        for (const c of clues) {
          if (c.status === 'PENDING') {
            c.status = 'REVOKED'
            processedClues++
          }
        }
      } else {
        return res.status(400).json({ message: '不支持的批量操作类型' })
      }
      processedEvents++
    }

    for (const d of touchedDates) store.rebuildEventsForDate(d)
    store.rebuildRiskForAll(fmtDate(new Date()))
    store.audit(req.user.name, `BATCH_${action.toUpperCase()}`, 'EVENT', eventIds.join(','),
      `批量执行 ${action}：涉及 ${processedEvents} 个事件、${processedClues} 条线索`)
    res.json({ action, processedEvents, processedClues })
  })

  router.post('/api/inspection-tasks/batch-urge', (req, res) => {
    if (!hasAnyRole(req.user, 'reviewer')) return res.status(403).json({ message: '当前角色无权执行批量督办' })
    const nowTs = Date.now()
    const targetIds = Array.isArray(req.body?.taskIds) && req.body.taskIds.length
      ? new Set(req.body.taskIds.map(Number))
      : null
    let urged = 0
    for (const t of store.tasks) {
      if (t.status === 'CLOSED' || t.status === 'FEEDBACK' || t.status === 'PENDING_DISPATCH') continue
      const match = targetIds ? targetIds.has(t.id) : t.dueTs < nowTs
      if (match) {
        t.urgeCount = (t.urgeCount || 0) + 1
        urged++
      }
    }
    if (urged > 0) {
      store.audit(req.user.name, 'BATCH_URGE_TASKS', 'TASK', `count:${urged}`, `批量催办 ${urged} 件超时/在办核查任务`)
    }
    res.json({ urged })
  })

  // ---------------- Dynamic Regulations Knowledge Base ----------------
  router.get('/api/regulations', (req, res) => {
    const kw = String(req.query.keyword || '').trim().toLowerCase()
    const pollutant = String(req.query.pollutant || '').trim()
    const ruleCode = String(req.query.ruleCode || '').trim()
    const category = String(req.query.category || '').trim()

    // Count live AI citation frequency per regulation ID
    const citeCounts = new Map()
    for (const ai of store.aiAssessments.values()) {
      for (const c of ai.citations || []) {
        citeCounts.set(c.id, (citeCounts.get(c.id) || 0) + 1)
      }
    }

    const list = store.regulations
      .filter(r => {
        if (kw && !`${r.id} ${r.law} ${r.clause} ${r.title} ${r.text}`.toLowerCase().includes(kw)) return false
        if (pollutant && !(r.pollutants || []).includes(pollutant)) return false
        if (ruleCode && !(r.ruleCodes || []).includes(ruleCode)) return false
        if (category && r.category !== category) return false
        return true
      })
      .map(r => ({
        ...r,
        citationCount: citeCounts.get(r.id) || 0
      }))

    res.json({
      items: list,
      total: store.regulations.length,
      customCount: store.regulations.filter(r => r.custom).length,
      pollutants: POLLUTANTS,
      rules: store.rules.map(r => ({ ruleCode: r.ruleCode, name: r.name }))
    })
  })

  router.post('/api/regulations', (req, res) => {
    const body = req.body || {}
    const law = String(body.law || '').trim()
    const clause = String(body.clause || '').trim()
    const title = String(body.title || '').trim()
    const text = String(body.text || '').trim()
    if (!law || !clause || !title || !text) {
      return res.status(400).json({ message: '法规/标准名称、条款号、标题与正文不能为空' })
    }
    const id = `CUSTOM-${Date.now().toString(36).toUpperCase()}`
    const item = {
      id,
      law,
      clause,
      title,
      effectiveDate: String(body.effectiveDate || fmtDate(new Date())).trim(),
      ruleCodes: Array.isArray(body.ruleCodes) && body.ruleCodes.length ? body.ruleCodes : ['R001'],
      pollutants: Array.isArray(body.pollutants) && body.pollutants.length ? body.pollutants : ['SO2', 'NOX', 'PM', 'COD', 'NH3N', 'VOC'],
      text,
      category: body.category || (/^(HJ|GB|DB)/.test(law) || law.includes('标准') ? '技术标准与限值' : '法律法规与管理办法'),
      custom: true,
      sortNo: store.regulations.length + 1
    }
    store.regulations.unshift(item)
    store.audit(req.user.name, 'CREATE_REGULATION', 'REGULATION', id, `新增法规/标准条款：${law} ${clause}`)
    res.json(item)
  })

  router.put('/api/regulations/:id', (req, res) => {
    const item = store.regulations.find(r => r.id === req.params.id)
    if (!item) return res.status(404).json({ message: '法规条款不存在' })
    const body = req.body || {}
    if (body.law !== undefined) item.law = String(body.law).trim()
    if (body.clause !== undefined) item.clause = String(body.clause).trim()
    if (body.title !== undefined) item.title = String(body.title).trim()
    if (body.text !== undefined) item.text = String(body.text).trim()
    if (body.effectiveDate !== undefined) item.effectiveDate = String(body.effectiveDate).trim()
    if (body.category !== undefined) item.category = String(body.category).trim()
    if (Array.isArray(body.ruleCodes)) item.ruleCodes = body.ruleCodes
    if (Array.isArray(body.pollutants)) item.pollutants = body.pollutants
    store.audit(req.user.name, 'UPDATE_REGULATION', 'REGULATION', item.id, `更新法规条款：${item.law} ${item.clause}`)
    res.json(item)
  })

  router.delete('/api/regulations/:id', (req, res) => {
    const idx = store.regulations.findIndex(r => r.id === req.params.id)
    if (idx < 0) return res.status(404).json({ message: '法规条款不存在' })
    const item = store.regulations[idx]
    if (!item.custom) return res.status(400).json({ message: '系统内置国标/法规条款不可删除，仅支持编辑或删除自定义条款' })
    store.regulations.splice(idx, 1)
    store.audit(req.user.name, 'DELETE_REGULATION', 'REGULATION', item.id, `删除自定义条款：${item.law} ${item.clause}`)
    res.json({ deleted: true, id: item.id })
  })

  // ---------------- Real-time Anomaly Simulator ----------------
  router.get('/api/simulator/overview', (_req, res) => {
    res.json({
      today: fmtDate(new Date()),
      presets: store.getSimulatorPresets(),
      history: store.simulations,
      enterprises: store.enterprises.map(e => ({
        id: e.id,
        name: e.name,
        region: e.region,
        industry: e.industry,
        riskScore: e.riskScore,
        riskLevel: e.riskLevel,
        points: store.points
          .filter(p => p.enterpriseId === e.id)
          .map(p => ({ id: p.id, pointName: p.pointName, pointType: p.pointType, pollutants: p.pollutants }))
      })),
      pollutants: POLLUTANTS
    })
  })

  router.post('/api/simulator/inject', async (req, res) => {
    try {
      const result = await store.injectSimulation(req.body || {}, req.user.name)
      res.json(result)
    } catch (err) {
      res.status(400).json({ message: err.message || '异常仿真注入失败' })
    }
  })

  // ---------------- Audit Logs & System Snapshot ----------------
  router.get('/api/audit-logs', (req, res) => {
    const kw = String(req.query.keyword || '').trim().toLowerCase()
    const targetType = String(req.query.targetType || '').trim()
    const operator = String(req.query.operator || '').trim()
    const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 120))

    const filtered = store.auditLogs.filter(log => {
      if (targetType && log.targetType !== targetType) return false
      if (operator && log.operator !== operator) return false
      if (kw && !`${log.action} ${log.targetType} ${log.targetId} ${log.operator} ${log.detail}`.toLowerCase().includes(kw)) return false
      return true
    })

    const byTypeMap = new Map()
    const operators = new Set()
    for (const log of store.auditLogs) {
      byTypeMap.set(log.targetType, (byTypeMap.get(log.targetType) || 0) + 1)
      if (log.operator) operators.add(log.operator)
    }

    const today = fmtDate(new Date())
    const dailyMap = new Map()
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i)
      dailyMap.set(d, { date: d, count: 0 })
    }
    for (const log of store.auditLogs) {
      const d = (log.createdAt || '').slice(0, 10)
      if (dailyMap.has(d)) dailyMap.get(d).count++
    }

    res.json({
      items: filtered.slice(0, limit),
      total: filtered.length,
      allTotal: store.auditLogs.length,
      byType: [...byTypeMap.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      operators: [...operators],
      dailyTrend: [...dailyMap.values()],
      lastSavedAt: store.lastSavedAt
    })
  })

  router.get('/api/settings/snapshot', (_req, res) => {
    const snap = store.exportSnapshot()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="fixed-source-snapshot-${fmtDate(new Date())}.json"`)
    res.send(JSON.stringify(snap, null, 2))
  })

  router.post('/api/settings/reset-demo', (req, res) => {
    store.resetDemoData(req.user.name)
    res.json(settingsPayload(req.user))
  })

  // ---------------- File Upload ----------------
  router.post('/api/files', upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ message: '请选择需要上传的文件' })
    res.json({
      name: req.file.originalname,
      url: `/uploads/${req.file.filename}`,
      size: req.file.size
    })
  })

  return router
}
