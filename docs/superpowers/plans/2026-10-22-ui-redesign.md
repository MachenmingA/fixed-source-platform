# 净源智研全端 UI 改版实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将 PC、移动 H5 和 Android 现场端统一为浅色监管工作台，并为全屏监管大屏保留一致的深色投屏主题。

**Architecture:** 先在 Vue 全局样式和 AppLayout 建立颜色、间距、导航及基础控件规范，再按业务路径调整页面布局。现有路由、接口、业务字段和状态流转保持不变；全屏大屏通过主题状态切换变量。H5 和 Android 共用相同的状态语义与任务步骤，但保留各自平台布局。

**Tech Stack:** Vue 3、Element Plus、ECharts、现有 CSS、Kotlin、Android Material 3。

**Spec:** `docs/superpowers/specs/2026-10-22-ui-redesign-design.md`

## Global Constraints

- 设计方向为浅色日常工作台，深色只用于全屏监管大屏。
- 不新增依赖，不改后端 API、数据模型、业务逻辑、路由或权限。
- 不引入只供截图展示的虚构业务数据；复用现有接口和数据。
- 风险、任务、设备状态同时保留文字/图标和颜色表达。
- PC 内容宽度覆盖 1280/1366/1440/1920px；移动 H5 按 390px 及窄屏布局。
- 保留用户已有的未提交设计稿；不删除文件、不提交、不移动分支指针。

## Review Focus

- **路由与业务行为：** 全屏/退出全屏、菜单跳转、查询、筛选和操作按钮仍走原有路径；实现时做源码级核对。
- **主题对比：** 深浅主题中的文字、图表和状态标签保持可读；检查主题变量是否被 scoped 硬编码颜色覆盖。
- **页面密度：** 1280px 桌面下导航、筛选、表格操作不互相挤压；对长页面保持合理滚动结构。
- **移动交互：** 390px 和窄屏下不出现横向溢出，关键触控目标高度不小于 48px。
- **跨端状态：** 同一任务/告警在 PC、H5、Android 中显示相同文案和严重度语义。

---

### Task 1: 建立共享视觉令牌与工作台外壳

**Files:**
- Modify: `frontend/src/styles.css`
- Modify: `frontend/src/layout/AppLayout.vue`
- Modify: `frontend/src/components/EChart.vue`

**Interfaces:**
- Consumes: 现有全局 CSS 变量、Element Plus 组件和 `route.path`。
- Produces: 一组可用于页面背景、内容面、文字、边框、品牌色、语义状态、圆角、阴影和焦点态的 CSS 令牌；AppLayout 提供统一分组导航、页头和大屏主题容器。

- [x] 调整全局浅色令牌与基础控件样式，保持现有类名可继续使用。
- [x] 将侧栏菜单分为监管态势、研判处置、规则评估、数据运行四组，保持原路由及菜单项不变。
- [x] 增加侧栏收起状态和明确的键盘焦点样式。
- [x] 让 `/dashboard` 普通状态使用工作台主题；为全屏状态提供可由页面开关的深色 CSS 变量。
- [x] 统一图表字体、tooltip 默认样式和容器响应尺寸，不改图表数据。

**Check:** 对照现有路由和图表组件调用，确认新令牌有默认浅色值，深色变量只在大屏全屏容器内生效。

### Task 2: 改造监管大屏、区域态势与地图组件

**Files:**
- Modify: `frontend/src/views/Dashboard.vue`
- Modify: `frontend/src/views/Cockpit.vue`
- Modify: `frontend/src/components/BeijingRiskMap.vue`

**Interfaces:**
- Consumes: 现有 `/api/dashboard/overview`、区域态势接口、企业/区域点击事件和地图图层状态。
- Produces: 浅色默认大屏、全屏深色投屏模式、统一地图控件和事件下钻呈现。

- [x] 将首页首屏整理为 KPI、北京地图、区域风险与待处理事件几个主模块。
- [x] 把采集质量、AI、任务态势作为次级信息，避免和地图同时争夺主焦点。
- [x] 保留全屏按钮并令其切换页面主题，而不是修改业务数据。
- [x] 将区域态势页面的图表主色统一到浅色工作台。
- [x] 保留 GeoJSON 离线地图、企业点击、地图缩放/平移及现有图层切换功能。

**Check:** 搜索并核对地图 click handler、路由跳转和所有图层开关仍被调用；确认主题切换不重置地图筛选状态。

### Task 3: 改造企业、事件和监测核心工作流

**Files:**
- Modify: `frontend/src/views/Enterprises.vue`
- Modify: `frontend/src/views/EnterpriseProfile.vue`
- Modify: `frontend/src/views/Events.vue`
- Modify: `frontend/src/views/Monitoring.vue`
- Modify: `frontend/src/components/EnterpriseEditDialog.vue`
- Modify: `frontend/src/components/PointEditDialog.vue`
- Modify: `frontend/src/components/LocationPicker.vue`

**Interfaces:**
- Consumes: 现有企业/点位/趋势/线索/事件接口、权限判断、筛选表单和编辑对话框。
- Produces: 一致的列表筛选、企业身份头部、事件证据工作区、监测图表筛选和表单样式。

- [x] 企业列表突出企业名、风险、区域、生产与台账状态；筛选和编辑能力保留。
- [x] 企业画像首屏展示身份、风险和待办摘要，后续按监测趋势、事件、点位和档案分区。
- [x] 事件详情的证据、AI 引用、建议及人工操作按清晰层级呈现。
- [x] 监测页统一企业/点位/污染物/日期筛选、KPI、图表与日汇总表的视觉层次。
- [x] 编辑企业、点位和地图选点表单沿用统一字段、错误提示和保存反馈样式。
- [x] 保留原有查询参数、API 请求、权限条件和跳转参数。

**Check:** 对照修改前的页面方法与 API 调用，确认筛选值、提交 payload 和跳转参数没有丢失。

### Task 4: 改造任务、系统管理、数据共享与报告页面

**Files:**
- Modify: `frontend/src/views/Tasks.vue`
- Modify: `frontend/src/views/Collect.vue`
- Modify: `frontend/src/views/DataQuality.vue`
- Modify: `frontend/src/views/Rules.vue`
- Modify: `frontend/src/views/Backtest.vue`
- Modify: `frontend/src/views/TestData.vue`
- Modify: `frontend/src/views/Integration.vue`
- Modify: `frontend/src/views/DataHub.vue`
- Modify: `frontend/src/views/Reports.vue`
- Modify: `frontend/src/views/ReportView.vue`
- Modify: `frontend/src/views/Login.vue`

**Interfaces:**
- Consumes: 现有接口、页面状态、现有筛选/分页/导出与角色显示逻辑。
- Produces: 共用的页面头、摘要指标、筛选表单、数据表、操作列和详情样式。

- [x] 任务页突出状态、SLA、反馈和任务时间线；关闭、督办、重试按钮沿用原权限和事件处理。
- [x] 采集、质量、规则、回测、测试数据页面区分“批次状态”“规则配置”“实验结果”等信息层级。
- [x] 集成、数据共享页突出投递状态、回执和重试记录；技术字段放入详情区。
- [x] 报告列表与报告打印详情使用一致的层级，打印时隐藏工作台控件。
- [x] 登录页统一品牌、角色入口和移动端入口样式。
- [x] 不改变导出字段、接口 payload 或页面路由。

**Check:** 逐页核对筛选、保存、启停、回测、导出、重试和打印处理函数仍连接原有事件处理。

### Task 5: 统一移动 H5 与 Android 现场端

**Files:**
- Modify: `frontend/src/views/mobile/MobileTasks.vue`
- Modify: `frontend/src/views/mobile/MobileTaskDetail.vue`
- Modify: `android/app/src/main/res/values/colors.xml`
- Modify: `android/app/src/main/res/values/themes.xml`
- Modify: `android/app/src/main/res/layout/activity_task_list.xml`
- Modify: `android/app/src/main/res/layout/item_task.xml`
- Modify: `android/app/src/main/res/layout/activity_task_detail.xml`

**Interfaces:**
- Consumes: 现有 `/api/mobile/*` 数据、Android `ApiClient` 和 UI 文案资源。
- Produces: 相同任务步骤、状态语义、风险标签和主操作层级；H5 与 Android 继续使用各自平台布局。

- [x] H5 任务卡突出状态、企业/点位、截止时间和下一步操作，避免头部信息占用过多首屏。
- [x] H5 详情按摘要、证据、现场指引、拍照附件、反馈的顺序组织。
- [x] Android 更新品牌色、Material 3 控件、任务卡和详情布局；保留相机、定位、水印、缓存与上传调用。
- [x] 保留与 PC 端 `statusMeta`/`severityMeta` 对应的状态语义。

**Check:** 对照 Kotlin API 调用与 H5 `/api/mobile/*` 请求，确认只改 UI 结构和样式，网络接口不变。

### Task 6: 构建与交付检查

**Files:**
- No new production files.

- [x] 运行前端生产构建，检查 Vue 模板和 CSS 编译错误。
- [x] 检查 `git diff --check`、变更文件列表和未提交设计稿状态。
- [x] 明确列出 Android 编译和运行时视觉检查的环境限制。

**Check:** 报告构建命令及退出状态；不运行测试套件，除非用户另行要求。

**执行记录（2026-10-22）：**

- `frontend/npm run build`：通过，Vite 转换 2274 个模块并完成生产构建。
- Android `res/**/*.xml`：PowerShell XML 解析通过，共 42 个文件；这不等同于 Android 资源链接或设备运行。
- `git diff --check`：无空白错误。
- Android `assembleDebug` 未完成：默认 Gradle 缓存目录遇到权限锁问题；改用临时缓存后因无法解析 `downloads.gradle.org` 而不能下载 Gradle 8.7。
- 浏览器视觉复核未完成：本机 Vite 开发服务器绑定 `127.0.0.1:5173` 返回 `EACCES`；本轮未运行测试套件，也未做 Android 设备运行检查。
