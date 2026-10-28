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
  Lock,
  MapLocation,
  OfficeBuilding,
  Setting,
  Share,
  TrendCharts,
  Warning
} from '@element-plus/icons-vue'

export const menuGroups = [
  {
    label: '日常工作',
    items: [
      { path: '/workbench', label: '今日工作台', icon: HomeFilled, desc: '按当前角色汇总今天要处理的任务模块', perm: 'workbench:view' }
    ]
  },
  {
    label: '监管态势',
    items: [
      { path: '/dashboard', label: '监管大屏', icon: DataLine, desc: '一屏掌握企业、事件、区域风险和实时动态', perm: 'dashboard:view' },
      { path: '/cockpit', label: '区域态势', icon: MapLocation, desc: '按区域、行业和风险矩阵看整体态势', perm: 'cockpit:view' },
      { path: '/enterprises', label: '企业画像', icon: OfficeBuilding, desc: '企业档案、排口、风险因子与历史线索', perm: 'enterprise:view' }
    ]
  },
  {
    label: '研判处置',
    items: [
      { path: '/events', label: '事件工作台', icon: Warning, desc: '线索聚合、AI/JEV 研判、确认与派单', perm: 'event:view' },
      { path: '/tasks', label: '核查任务', icon: List, desc: '任务下发、督办、现场反馈与闭环', perm: 'task:view' },
      { path: '/monitoring', label: '监测数据', icon: TrendCharts, desc: '小时数据、趋势曲线和时段画像', perm: 'monitoring:view' },
      { path: '/data-quality', label: '数据质量', icon: CircleCheck, desc: '缺失、恒值和突变问题排查', perm: 'quality:view' },
      { path: '/reports', label: '核查报告', icon: Document, desc: '由证据、研判和现场反馈生成报告草稿', perm: 'report:view' }
    ]
  },
  {
    label: '规则评估',
    items: [
      { path: '/rules', label: '规则配置', icon: Setting, desc: '启停和编辑 R001–R005 规则', perm: 'rule:view' },
      { path: '/backtest', label: '规则回测', icon: TrendCharts, desc: '用注入标签验证规则准确率', perm: 'backtest:view' },
      { path: '/jev-evaluation', label: 'JEV 评估', icon: Aim, desc: '用人工确认和现场反馈校准概率与阈值', perm: 'jev:evaluate' },
      { path: '/test-data', label: '测试数据', icon: DataAnalysis, desc: '查看异常注入标签并导出', perm: 'testdata:view' }
    ]
  },
  {
    label: '数据运行',
    items: [
      { path: '/collect', label: '采集批次', icon: Download, desc: '每日采集批次的执行与回放', perm: 'collect:view' },
      { path: '/integration', label: '集成对账', icon: Connection, desc: '下发回执、现场反馈和差异核对', perm: 'integration:view' },
      { path: '/data-hub', label: '数据共享', icon: Share, desc: '国家平台推送回执与开放数据接口', perm: 'datahub:view' }
    ]
  },
  {
    label: '系统管理',
    items: [
      { path: '/permissions', label: '角色权限', icon: Lock, desc: '查看角色、权限点和接口访问矩阵', perm: 'permission:view' }
    ]
  }
]
