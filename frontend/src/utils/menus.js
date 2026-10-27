import {
  CircleCheck,
  Connection,
  DataAnalysis,
  DataLine,
  Document,
  Download,
  List,
  MapLocation,
  OfficeBuilding,
  Setting,
  Share,
  TrendCharts,
  Warning
} from '@element-plus/icons-vue'

export const menuGroups = [
  {
    label: '监管态势',
    items: [
      { path: '/dashboard', label: '监管大屏', icon: DataLine },
      { path: '/cockpit', label: '区域态势', icon: MapLocation },
      { path: '/enterprises', label: '企业画像', icon: OfficeBuilding }
    ]
  },
  {
    label: '研判处置',
    items: [
      { path: '/events', label: '事件工作台', icon: Warning },
      { path: '/tasks', label: '核查任务', icon: List },
      { path: '/monitoring', label: '监测数据', icon: TrendCharts },
      { path: '/data-quality', label: '数据质量', icon: CircleCheck },
      { path: '/reports', label: '核查报告', icon: Document }
    ]
  },
  {
    label: '规则评估',
    items: [
      { path: '/rules', label: '规则配置', icon: Setting },
      { path: '/backtest', label: '规则回测', icon: TrendCharts },
      { path: '/test-data', label: '测试数据', icon: DataAnalysis }
    ]
  },
  {
    label: '数据运行',
    items: [
      { path: '/collect', label: '采集批次', icon: Download },
      { path: '/integration', label: '集成对账', icon: Connection },
      { path: '/data-hub', label: '数据共享', icon: Share }
    ]
  }
]
