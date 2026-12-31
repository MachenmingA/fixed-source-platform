import {
  Aim,
  CircleCheck,
  Connection,
  DataAnalysis,
  DataLine,
  Document,
  Download,
  HomeFilled,
  List,
  MagicStick,
  MapLocation,
  OfficeBuilding,
  Reading,
  Setting,
  Share,
  Tickets,
  Tools,
  TrendCharts,
  Warning
} from '@element-plus/icons-vue'

export const menuGroups = [
  {
    key: 'core',
    label: '核心工作',
    collapsible: false,
    items: [
      { path: '/workbench', label: '今日工作台', icon: HomeFilled, desc: '按当前角色汇总今日优先待办与快捷入口', perm: 'workbench:view' },
      { path: '/dashboard', label: '监管大屏', icon: DataLine, desc: '全屏掌握企业、事件、区域风险与实时动态', perm: 'dashboard:view' },
      { path: '/events', label: '事件工作台', icon: Warning, desc: '线索聚合、快速研判、确认与派单处置', perm: 'event:view' },
      { path: '/tasks', label: '核查任务', icon: List, desc: '任务下发、超时督办、现场反馈与闭环', perm: 'task:view' },
      { path: '/enterprises', label: '企业画像', icon: OfficeBuilding, desc: '企业档案、排口监控、多企对比与历史线索', perm: 'enterprise:view' },
      { path: '/monitoring', label: '监测数据', icon: TrendCharts, desc: '小时数据曲线、排放标准对比与时段画像', perm: 'monitoring:view' },
      { path: '/reports', label: '核查报告', icon: Document, desc: '基于证据、研判与现场反馈生成报告草稿', perm: 'report:view' }
    ]
  },
  {
    key: 'tools',
    label: '研判工具',
    collapsible: false,
    items: [
      { path: '/regulations', label: '法规标准库', icon: Reading, desc: '检索排放标准、执法法规及条款引用统计', perm: 'rule:view' },
      { path: '/simulator', label: '异常仿真推演', icon: MagicStick, desc: '注入排口异常曲线，实时验证规则与 AI 研判', perm: 'testdata:view' },
      { path: '/rules', label: '规则配置', icon: Setting, desc: '管理自动识别规则、阈值与启停状态', perm: 'rule:view' },
      { path: '/data-quality', label: '数据质量', icon: CircleCheck, desc: '缺失、恒值、倒挂与突变问题排查', perm: 'quality:view' }
    ]
  },
  {
    key: 'system',
    label: '系统与数据',
    collapsible: true,
    items: [
      { path: '/cockpit', label: '区域态势', icon: MapLocation, desc: '按区域、行业与风险矩阵查看分布态势', perm: 'cockpit:view' },
      { path: '/backtest', label: '规则回测', icon: TrendCharts, desc: '使用注入标签验证规则命中率与误报率', perm: 'backtest:view' },
      { path: '/jev-evaluation', label: 'JEV 评估', icon: Aim, desc: '用人工确认与现场反馈校准概率与阈值', perm: 'jev:evaluate' },
      { path: '/test-data', label: '测试数据', icon: DataAnalysis, desc: '查看异常注入标签并导出评估样本', perm: 'testdata:view' },
      { path: '/collect', label: '采集批次', icon: Download, desc: '每日采集批次执行记录与回放', perm: 'collect:view' },
      { path: '/integration', label: '集成对账', icon: Connection, desc: '任务下发回执、现场反馈与差异核对', perm: 'integration:view' },
      { path: '/data-hub', label: '数据共享', icon: Share, desc: '国家平台推送回执与开放数据接口', perm: 'datahub:view' },
      { path: '/audit', label: '合规审计', icon: Tickets, desc: '追溯登录、研判、派单、仿真与配置变更', perm: 'permission:view' },
      { path: '/settings', label: '系统设置', icon: Tools, desc: '角色权限矩阵、功能开关与本地持久化存储', perm: 'permission:view' }
    ]
  }
]
