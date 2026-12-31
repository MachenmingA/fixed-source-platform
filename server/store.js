import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decide as jevDecide } from '../jev/src/engines/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function loadJson(relPath, fallback = []) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'))
  } catch {
    return fallback
  }
}

export const RAW_RULES = loadJson('backend/src/main/resources/knowledge/judge-rules.json', [])
export const REGULATIONS = loadJson('backend/src/main/resources/knowledge/regulations.json', [])

// ---------------- Helpers ----------------
export function pad2(n) {
  return String(n).padStart(2, '0')
}

export function fmtDate(d) {
  const dt = d instanceof Date ? d : new Date(d)
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`
}

export function fmtDateTime(d) {
  const dt = d instanceof Date ? d : new Date(d)
  return `${fmtDate(dt)} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`
}

export function fmtDateTimeSec(d) {
  const dt = d instanceof Date ? d : new Date(d)
  return `${fmtDateTime(dt)}:${pad2(dt.getSeconds())}`
}

export function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return fmtDate(dt)
}

export function round(v, digits = 2) {
  const s = Math.pow(10, digits)
  return Math.round(v * s) / s
}

export function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex')
}

export function hmacSha256(secret, str) {
  return crypto.createHmac('sha256', secret).update(str, 'utf8').digest('hex')
}

function hashInt(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function seededRand(seed) {
  let x = (seed >>> 0) || 123456789
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

export function escHtml(v) {
  if (v == null) return ''
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// ---------------- Permissions & Users ----------------
export const PERMISSION_DEFS = [
  { key: 'workbench:view', label: '查看工作台', group: '基础' },
  { key: 'dashboard:view', label: '查看监管大屏', group: '基础' },
  { key: 'cockpit:view', label: '查看区域态势', group: '基础' },
  { key: 'enterprise:view', label: '查看企业画像', group: '企业' },
  { key: 'enterprise:edit', label: '维护企业台账', group: '企业' },
  { key: 'event:view', label: '查看事件与线索', group: '研判' },
  { key: 'event:assess', label: '运行 AI / JEV 辅助研判', group: '研判' },
  { key: 'event:review', label: '确认/撤销/拆分线索', group: '研判' },
  { key: 'task:view', label: '查看核查任务', group: '处置' },
  { key: 'task:manage', label: '生成/下发/督办/关闭任务', group: '处置' },
  { key: 'task:feedback', label: '录入现场反馈', group: '处置' },
  { key: 'mobile:task', label: '使用移动核查端', group: '处置' },
  { key: 'monitoring:view', label: '查看监测数据', group: '数据' },
  { key: 'quality:view', label: '查看数据质量', group: '数据' },
  { key: 'rule:view', label: '查看规则', group: '规则' },
  { key: 'rule:manage', label: '编辑规则', group: '规则' },
  { key: 'backtest:view', label: '查看回测', group: '规则' },
  { key: 'backtest:run', label: '执行回测', group: '规则' },
  { key: 'testdata:view', label: '查看测试数据', group: '规则' },
  { key: 'collect:view', label: '查看采集批次', group: '运行' },
  { key: 'collect:run', label: '执行每日采集', group: '运行' },
  { key: 'integration:view', label: '查看集成对账', group: '运行' },
  { key: 'integration:manage', label: '重试/对账操作', group: '运行' },
  { key: 'datahub:view', label: '查看数据共享', group: '共享' },
  { key: 'datahub:manage', label: '发布数据包/维护订阅', group: '共享' },
  { key: 'report:view', label: '查看核查报告', group: '报告' },
  { key: 'report:generate', label: '生成核查报告', group: '报告' },
  { key: 'file:upload', label: '上传附件', group: '文件' },
  { key: 'datasource:manage', label: '维护数据源配置', group: '系统' },
  { key: 'jev:evaluate', label: '查看 JEV 评估与校准', group: '研判' },
  { key: 'jev:tune', label: '应用 JEV 校准阈值', group: '研判' },
  { key: 'permission:view', label: '查看系统设置', group: '系统' },
  { key: 'permission:manage', label: '管理角色权限', group: '系统' }
]

export function defaultRolePermissions() {
  const analyst = [
    'workbench:view', 'dashboard:view', 'cockpit:view', 'enterprise:view',
    'event:view', 'event:assess', 'jev:evaluate', 'task:view', 'monitoring:view', 'quality:view',
    'rule:view', 'backtest:view', 'backtest:run', 'testdata:view',
    'collect:view', 'integration:view', 'datahub:view', 'report:view', 'file:upload'
  ]
  const reviewer = [
    ...analyst,
    'enterprise:edit', 'event:review', 'task:manage', 'task:feedback', 'mobile:task', 'report:generate'
  ]
  const admin = PERMISSION_DEFS.map(d => d.key)
  const inspector = ['workbench:view', 'mobile:task', 'task:feedback', 'file:upload']
  const system = ['datahub:view', 'datahub:manage']
  return {
    analyst: { key: 'analyst', label: '监测分析人员', permissions: [...analyst] },
    reviewer: { key: 'reviewer', label: '审核人员', permissions: [...reviewer] },
    admin: { key: 'admin', label: '系统管理员', permissions: [...admin] },
    inspector: { key: 'inspector', label: '现场核查人员', permissions: [...inspector] },
    system: { key: 'system', label: '数据交换服务', permissions: [...system] }
  }
}

export const USERS = {
  analyst: { username: 'analyst', name: '陈分析', role: 'analyst', roleLabel: '监测分析人员' },
  reviewer: { username: 'reviewer', name: '周审核', role: 'reviewer', roleLabel: '审核人员' },
  inspector: { username: 'inspector', name: '李现场', role: 'inspector', roleLabel: '现场核查人员' },
  admin: { username: 'admin', name: '系统管理员', role: 'admin', roleLabel: '系统管理员' },
  datahub: { username: 'datahub', name: '国家数据仓服务', role: 'system', roleLabel: '数据交换服务' }
}

// ---------------- Seed Master Data ----------------
export const POLLUTANTS = [
  { code: 'SO2', name: '二氧化硫', unit: 'mg/m³', limitValue: 50, limit: 50, standardRef: 'GB 16297-1996' },
  { code: 'NOX', name: '氮氧化物', unit: 'mg/m³', limitValue: 100, limit: 100, standardRef: 'GB 16297-1996' },
  { code: 'PM', name: '颗粒物', unit: 'mg/m³', limitValue: 20, limit: 20, standardRef: 'GB 16297-1996' },
  { code: 'COD', name: '化学需氧量', unit: 'mg/L', limitValue: 500, limit: 500, standardRef: 'GB 8978-1996' },
  { code: 'NH3N', name: '氨氮', unit: 'mg/L', limitValue: 45, limit: 45, standardRef: 'GB 8978-1996' },
  { code: 'VOC', name: '挥发性有机物', unit: 'mg/m³', limitValue: 60, limit: 60, standardRef: 'DB11/ 1227-2015' }
]
export const POLLUTANT_MAP = Object.fromEntries(POLLUTANTS.map(p => [p.code, p]))

const RAW_ENTERPRISES = [
  ['E001', '华辰热电有限公司', '电力热力', '海淀区', '重点', '91110108MA01HC001', '北京市海淀区永丰路12号', '张建国', '李强', '010-68761188', 116.2869, 40.0416, 'NORMAL', '91110108MA01HC001001P'],
  ['E002', '北辰化工有限公司', '化工', '朝阳区', '重点', '91110105MA01BC002', '北京市朝阳区金盏北路8号', '王海峰', '赵敏', '010-85762233', 116.4953, 39.9490, 'NORMAL', '91110105MA01BC002001P'],
  ['E003', '京北制药股份有限公司', '医药制造', '昌平区', '一般', '91110114MA01JB003', '北京市昌平区生命科学园路21号', '陈立', '刘莹', '010-80726655', 116.2479, 40.2201, 'NORMAL', '91110114MA01JB003001P'],
  ['E004', '通达造纸有限公司', '造纸', '通州区', '重点', '91110112MA01TD004', '北京市通州区宋庄镇工业区6号', '侯志强', '孙倩', '010-89586677', 116.6589, 39.9090, 'LIMITED', '91110112MA01TD004001P'],
  ['E005', '绿源食品有限公司', '食品加工', '丰台区', '一般', '91110106MA01LY005', '北京市丰台区南苑路36号', '周文', '杨帆', '010-67991234', 116.2870, 39.8580, 'NORMAL', '91110106MA01LY005001P'],
  ['E006', '恒信表面涂装有限公司', '表面涂装', '大兴区', '重点', '91110115MA01HX006', '北京市大兴区亦庄经济开发区兴业街9号', '马俊', '高蕾', '010-67893322', 116.3410, 39.7260, 'NORMAL', '91110115MA01HX006001P'],
  ['E007', '燕山新材料有限公司', '建材', '房山区', '重点', '91110111MA01YS007', '北京市房山区燕山新材料基地纬三路5号', '冯磊', '韩梅', '010-69345566', 116.1430, 39.7490, 'LIMITED', '91110111MA01YS007001P'],
  ['E008', '清源水务有限公司', '污水处理', '顺义区', '重点', '91110113MA01QY008', '北京市顺义区空港工业区B区天纬四街7号', '朱明', '董然', '010-80497788', 116.6540, 40.1300, 'NORMAL', '91110113MA01QY008001P'],
  ['E009', '瑞康生物科技有限公司', '医药制造', '海淀区', '一般', '91110108MA01RK009', '北京市海淀区永丰产业基地丰贤中路15号', '刘志远', '沈悦', '010-62887766', 116.3100, 40.0300, 'NORMAL', '91110108MA01RK009001P'],
  ['E010', '金桥印刷有限公司', '印刷', '石景山区', '一般', '91110107MA01JQ010', '北京市石景山区八大处路27号', '韩立', '崔杰', '010-68873344', 116.2230, 39.9060, 'NORMAL', '91110107MA01JQ010001P'],
  ['E011', '京西焚烧发电有限公司', '垃圾焚烧', '门头沟区', '重点', '91110109MA01JR011', '北京市门头沟区永定镇工业区8号', '赵军', '钱程', '010-69801234', 116.1010, 39.9400, 'NORMAL', '91110109MA01JR011001P'],
  ['E012', '顺义汽车零部件有限公司', '汽车制造', '顺义区', '重点', '91110113MA01QC012', '北京市顺义区仁和镇工业区12号', '孙浩', '李娜', '010-89493321', 116.6540, 40.1280, 'NORMAL', '91110113MA01QC012001P'],
  ['E013', '亦庄半导体材料有限公司', '电子制造', '大兴区', '重点', '91110115MA01BD013', '北京市大兴区亦庄经济技术开发区科创街18号', '周涛', '吴敏', '010-67885566', 116.5060, 39.7950, 'NORMAL', '91110115MA01BD013001P'],
  ['E014', '昌平家具制造有限公司', '家具制造', '昌平区', '一般', '91110114MA01JJ014', '北京市昌平区马池口镇家具产业园6号', '郑凯', '王芳', '010-60772211', 116.2310, 40.2200, 'LIMITED', '91110114MA01JJ014001P'],
  ['E015', '通州橡胶制品有限公司', '橡胶制品', '通州区', '重点', '91110112MA01XJ015', '北京市通州区漷县镇工业区9号', '冯强', '陈静', '010-80596677', 116.6580, 39.9020, 'NORMAL', '91110112MA01XJ015001P'],
  ['E016', '房山水泥制品有限公司', '建材', '房山区', '重点', '91110111MA01SN016', '北京市房山区琉璃河镇建材基地3号', '蒋伟', '褚红', '010-89381234', 116.1430, 39.7490, 'NORMAL', '91110111MA01SN016001P'],
  ['E017', '平谷纺织印染有限公司', '纺织印染', '平谷区', '重点', '91110117MA01FZ017', '北京市平谷区兴谷开发区纺织路5号', '沈磊', '卫娟', '010-69962233', 117.1210, 40.1400, 'LIMITED', '91110117MA01FZ017001P'],
  ['E018', '怀柔集中供热有限公司', '电力热力', '怀柔区', '重点', '91110116MA01GR018', '北京市怀柔区庙城镇供热厂路2号', '韩冰', '杨丽', '010-69643355', 116.6320, 40.3160, 'NORMAL', '91110116MA01GR018001P'],
  ['E019', '密云酒业有限公司', '食品加工', '密云区', '一般', '91110118MA01JY019', '北京市密云区经济开发区酒厂路7号', '曹阳', '朱琳', '010-69087766', 116.8430, 40.3770, 'NORMAL', '91110118MA01JY019001P'],
  ['E020', '延庆中药饮片有限公司', '医药制造', '延庆区', '一般', '91110119MA01ZY020', '北京市延庆区康庄镇中药园4号', '谢峰', '秦悦', '010-69131122', 115.9750, 40.4560, 'NORMAL', '91110119MA01ZY020001P'],
  ['E021', '朝阳电子组装有限公司', '电子制造', '朝阳区', '一般', '91110105MA01DZ021', '北京市朝阳区酒仙桥电子城7号', '邓超', '许晴', '010-64372288', 116.4860, 39.9210, 'NORMAL', '91110105MA01DZ021001P'],
  ['E022', '海淀检测技术有限公司', '科研检测', '海淀区', '一般', '91110108MA01JC022', '北京市海淀区上地信息路11号', '罗斌', '何洁', '010-62985544', 116.2980, 40.0420, 'NORMAL', '91110108MA01JC022001P'],
  ['E023', '丰台餐厨处理有限公司', '固废处理', '丰台区', '重点', '91110106MA01CC023', '北京市丰台区北宫镇餐厨处理厂1号', '高翔', '吕薇', '010-83891166', 116.2870, 39.8580, 'NORMAL', '91110106MA01CC023001P'],
  ['E024', '石景山机械加工有限公司', '机械制造', '石景山区', '一般', '91110107MA01JX024', '北京市石景山区古城机械厂路6号', '林涛', '苏静', '010-88912233', 116.2230, 39.9060, 'NORMAL', '91110107MA01JX024001P'],
  ['E025', '大兴印刷包装有限公司', '印刷', '大兴区', '一般', '91110115MA01YS025', '北京市大兴区黄村镇印刷包装园8号', '魏东', '丁玲', '010-69234455', 116.3410, 39.7260, 'NORMAL', '91110115MA01YS025001P'],
  ['E026', '通州汽车维修有限公司', '汽车维修', '通州区', '一般', '91110112MA01WX026', '北京市通州区梨园镇汽修园15号', '袁华', '范敏', '010-81526677', 116.6580, 39.9090, 'LIMITED', '91110112MA01WX026001P'],
  ['E027', '顺义食品饮料有限公司', '食品加工', '顺义区', '一般', '91110113MA01YL027', '北京市顺义区牛栏山镇食品园10号', '唐勇', '石蕾', '010-69417788', 116.6540, 40.1300, 'NORMAL', '91110113MA01YL027001P'],
  ['E028', '昌平生物制药有限公司', '医药制造', '昌平区', '重点', '91110114MA01ZY028', '北京市昌平区中关村生命科学园28号', '薛刚', '白露', '010-80729911', 116.2480, 40.2200, 'NORMAL', '91110114MA01ZY028001P'],
  ['E029', '房山防水材料有限公司', '建材', '房山区', '重点', '91110111MA01FS029', '北京市房山区阎村镇防水材料基地5号', '贺军', '常青', '010-89318899', 116.1430, 39.7490, 'NORMAL', '91110111MA01FS029001P'],
  ['E030', '门头沟污水处理有限公司', '污水处理', '门头沟区', '重点', '91110109MA01WS030', '北京市门头沟区污水厂路1号', '毛磊', '文静', '010-69851122', 116.1020, 39.9410, 'NORMAL', '91110109MA01WS030001P']
]

const RAW_POINTS = [
  ['P001-1', 'E001', '1号废气排口', '1号机组废气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P001-2', 'E001', '2号废气排口', '2号机组废气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P002-1', 'E002', '工艺废气排口', '工艺废气监测点', '废气', ['SO2', 'NOX', 'VOC']],
  ['P002-2', 'E002', '锅炉废气排口', '锅炉烟气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P003-1', 'E003', '发酵废气排口', '发酵尾气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P003-2', 'E003', '污水总排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P004-1', 'E004', '造纸废水总排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P004-2', 'E004', '锅炉废气排口', '锅炉烟气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P005-1', 'E005', '食品废水总排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P005-2', 'E005', '燃气锅炉排口', '锅炉烟气监测点', '废气', ['NOX', 'SO2']],
  ['P006-1', 'E006', '涂装废气排口1', '涂装线1废气监测点', '废气', ['VOC', 'PM', 'SO2']],
  ['P006-2', 'E006', '涂装废气排口2', '涂装线2废气监测点', '废气', ['VOC', 'PM']],
  ['P007-1', 'E007', '窑炉废气排口', '窑炉烟气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P007-2', 'E007', '原料堆场排口', '堆场颗粒物监测点', '废气', ['PM', 'SO2']],
  ['P008-1', 'E008', '进水监测点', '进水水质监测点', '废水', ['COD', 'NH3N']],
  ['P008-2', 'E008', '出水总排口', '出水水质监测点', '废水', ['COD', 'NH3N']],
  ['P009-1', 'E009', '研发废气排口', '研发楼废气监测点', '废气', ['VOC', 'NOX']],
  ['P009-2', 'E009', '污水总排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P010-1', 'E010', '印刷废气排口', '印刷车间废气监测点', '废气', ['VOC', 'PM']],
  ['P010-2', 'E010', '危废暂存间排口', '暂存间废气监测点', '废气', ['VOC', 'SO2']],
  ['P011-1', 'E011', '焚烧烟气排口', '焚烧炉烟气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P011-2', 'E011', '渗滤液处理排口', '渗滤液出水监测点', '废水', ['COD', 'NH3N']],
  ['P012-1', 'E012', '涂装废气排口', '涂装线废气监测点', '废气', ['VOC', 'PM']],
  ['P012-2', 'E012', '废水总排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P013-1', 'E013', '工艺废气排口', '工艺尾气监测点', '废气', ['VOC', 'NOX']],
  ['P013-2', 'E013', '废水站排口', '废水站出水监测点', '废水', ['COD', 'NH3N']],
  ['P014-1', 'E014', '喷漆废气排口', '喷漆房废气监测点', '废气', ['VOC', 'PM']],
  ['P015-1', 'E015', '密炼废气排口', '密炼车间废气监测点', '废气', ['VOC', 'PM']],
  ['P015-2', 'E015', '橡胶废水排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P016-1', 'E016', '窑炉废气排口', '窑炉烟气监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P017-1', 'E017', '定型废气排口', '定型机废气监测点', '废气', ['VOC', 'PM']],
  ['P017-2', 'E017', '印染废水排口', '印染废水总排口', '废水', ['COD', 'NH3N']],
  ['P018-1', 'E018', '1号锅炉烟气排口', '1号锅炉监测点', '废气', ['SO2', 'NOX', 'PM']],
  ['P018-2', 'E018', '2号锅炉烟气排口', '2号锅炉监测点', '废气', ['NOX', 'SO2']],
  ['P019-1', 'E019', '酿造废水排口', '酿造废水监测点', '废水', ['COD', 'NH3N']],
  ['P019-2', 'E019', '燃气锅炉排口', '锅炉烟气监测点', '废气', ['NOX', 'SO2']],
  ['P020-1', 'E020', '提取废气排口', '提取车间废气监测点', '废气', ['VOC', 'PM']],
  ['P020-2', 'E020', '中药废水排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P021-1', 'E021', '焊接废气排口', '焊接车间废气监测点', '废气', ['PM', 'NOX']],
  ['P021-2', 'E021', '清洗废水排口', '清洗废水监测点', '废水', ['COD', 'NH3N']],
  ['P022-1', 'E022', '实验废气排口', '实验室废气监测点', '废气', ['VOC', 'NOX']],
  ['P022-2', 'E022', '实验废水排口', '实验室废水监测点', '废水', ['COD', 'NH3N']],
  ['P023-1', 'E023', '沼气锅炉排口', '沼气锅炉监测点', '废气', ['NOX', 'SO2']],
  ['P023-2', 'E023', '渗滤液排口', '渗滤液出水监测点', '废水', ['COD', 'NH3N']],
  ['P024-1', 'E024', '打磨废气排口', '打磨车间废气监测点', '废气', ['PM', 'SO2']],
  ['P025-1', 'E025', '印刷废气排口', '印刷车间废气监测点', '废气', ['VOC', 'PM']],
  ['P025-2', 'E025', '印刷废水排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P026-1', 'E026', '喷漆废气排口', '维修喷漆房监测点', '废气', ['VOC', 'PM']],
  ['P027-1', 'E027', '锅炉烟气排口', '燃气锅炉监测点', '废气', ['NOX', 'SO2']],
  ['P027-2', 'E027', '食品废水排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P028-1', 'E028', '发酵废气排口', '发酵车间废气监测点', '废气', ['VOC', 'PM']],
  ['P028-2', 'E028', '制药废水排口', '废水总排口监测点', '废水', ['COD', 'NH3N']],
  ['P029-1', 'E029', '沥青废气排口', '沥青车间废气监测点', '废气', ['VOC', 'PM']],
  ['P029-2', 'E029', '导热油炉排口', '导热油炉监测点', '废气', ['NOX', 'SO2']],
  ['P030-1', 'E030', '进水监测点', '进水水质监测点', '废水', ['COD', 'NH3N']],
  ['P030-2', 'E030', '出水总排口', '出水水质监测点', '废水', ['COD', 'NH3N']]
]

const PUBLIC_KEY_UNITS = [
  ['BJ-2018-001', '北京荷美尔食品有限公司', '朝阳区', '911100006000297122', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-002', '北京京丰燃气发电有限责任公司', '丰台区', '911100007546789268', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-003', '瑞萨半导体（北京）有限公司', '海淀区', '91110108600042247X', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-004', '中国石油化工股份有限公司北京燕山分公司', '房山区', '91110304802763501L', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-005', '蒙牛乳业（北京）有限责任公司', '通州区', '91110000744735827H', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-006', '北京首钢冷轧薄板有限公司', '顺义区', '91110000678206539E', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-007', '北汽福田汽车股份有限公司北京欧辉客车分公司', '昌平区', '91110114777687681K', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-008', '统一石油化工有限公司', '大兴区', '91110000102888960U', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-009', '北京福田戴姆勒汽车有限公司', '怀柔区', '9111000071788494XU', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['BJ-2018-010', '北京市老才臣食品有限公司', '平谷区', '91110117700009698W', '水环境重点排污单位', '2018', '北京市生态环境局公开名录', 'https://sthjj.beijing.gov.cn/bjhrb/index/xxgk69/sthjlyzwg/wrygl/830495/index.html'],
  ['CHY-2020-001', '北京城市排水集团有限责任公司高碑店污水处理厂', '朝阳区', '911101058016915345', '水环境重点排污单位', '2020', '朝阳区生态环境局公开名录', 'http://www.bjchy.gov.cn/dynamic/notice/8a24fe837128f1500171292821e4021a.html'],
  ['CHY-2020-002', '北京京能高安屯燃气热电有限责任公司', '朝阳区', '911100005674558745', '水环境/大气环境重点排污单位', '2020', '朝阳区生态环境局公开名录', 'http://www.bjchy.gov.cn/dynamic/notice/8a24fe837128f1500171292821e4021a.html'],
  ['CHY-2020-003', '华能北京热电有限责任公司', '朝阳区', '91110000X26000551M', '水环境/大气环境重点排污单位', '2020', '朝阳区生态环境局公开名录', 'http://www.bjchy.gov.cn/dynamic/notice/8a24fe837128f1500171292821e4021a.html'],
  ['CHY-2020-004', '北京太阳宫燃气热电有限公司', '朝阳区', '91110000781700113N', '水环境/大气环境重点排污单位', '2020', '朝阳区生态环境局公开名录', 'http://www.bjchy.gov.cn/dynamic/notice/8a24fe837128f1500171292821e4021a.html']
].map(r => ({
  recordKey: r[0], title: r[1], region: r[2], creditCode: r[3],
  category: r[4], annual: r[5], sourceName: r[6], sourceUrl: r[7]
}))

const PUBLIC_STANDARDS = [
  ['GB16297-1996', '大气污染物综合排放标准', '国家标准', 'GB 16297-1996', '国家环境保护局、国家技术监督局', '1996-04-12', '1997-01-01', '固定源大气污染物排放限值；行业标准发布后按行业标准执行', '国家标准全文公开系统', 'https://openstd.samr.gov.cn/bzgk/gb/newGbInfo?hcno=72B7BB9338A1B19773000E6E318AEB44'],
  ['GB8978-1996', '污水综合排放标准', '国家标准', 'GB 8978-1996', '国家环境保护局、国家技术监督局', '1996-10-04', '1998-01-01', '水污染物最高允许排放浓度与部分行业排水量；行业标准优先执行', '国家标准全文公开系统', 'https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=1BF9CDBD6FDE2AD5053C69A36318972C'],
  ['GB37822-2019', '挥发性有机物无组织排放控制标准', '国家标准', 'GB 37822-2019', '生态环境部、国家市场监督管理总局', '2019-05-24', '2019-07-01', 'VOCs 物料储存、转移输送、工艺过程、设备泄漏和敞开液面等无组织排放控制要求', '生态环境部标准公开信息', 'https://www.mee.gov.cn/'],
  ['HJ819-2017', '排污单位自行监测技术指南 总则', '环境保护标准', 'HJ 819-2017', '环境保护部', '2017-04-25', '2017-06-01', '自行监测一般要求、监测方案、质量保证与质量控制、信息记录和报告', '生态环境部标准公开信息', 'https://www.mee.gov.cn/'],
  ['PERMIT-PORTAL', '全国排污许可证管理信息平台（公开端）', '数据平台', 'permit.mee.gov.cn', '生态环境部', '2021-03-01', '2021-03-01', '可查询排污单位排口位置、排放污染物种类、排放浓度限值、执行标准和执行报告等公开信息', '全国排污许可证管理信息平台', 'https://permit.mee.gov.cn/permitExt/defaults/default-index!getInformation.action']
].map(r => ({
  recordKey: r[0], title: r[1], category: r[2], standardCode: r[3], issuer: r[4],
  publishDate: r[5], effectiveDate: r[6], scope: r[7], sourceName: r[8], sourceUrl: r[9]
}))

// Explicit 8-slot anomaly playbook mirroring MockSourceService.java
const EXPLICIT_ANOMALIES = new Map([
  ['1|P001-1|SO2', { type: 'EXCEED', startHour: 10, endHour: 13, value: 90, status: 'NORMAL' }],
  ['1|P002-1|NOX', { type: 'MISSING', startHour: 8, endHour: 13, value: 0, status: 'NORMAL' }],
  ['1|P003-2|COD', { type: 'CONSTANT', startHour: 2, endHour: 9, value: 88, status: 'NORMAL' }],
  ['1|P004-2|SO2', { type: 'JUMP', startHour: 15, endHour: 15, value: 48, status: 'NORMAL' }],
  ['1|P005-2|SO2', { type: 'STATUS', startHour: 5, endHour: 7, value: 40, status: 'FAULT' }],
  ['1|P006-1|VOC', { type: 'EXCEED', startHour: 9, endHour: 12, value: 95, status: 'NORMAL' }],
  ['1|P006-2|VOC', { type: 'ZERO', startHour: 3, endHour: 6, value: 0, status: 'NORMAL' }],
  ['2|P004-1|COD', { type: 'CONSTANT', startHour: 0, endHour: 7, value: 120, status: 'NORMAL' }],
  ['2|P007-1|NOX', { type: 'EXCEED', startHour: 18, endHour: 20, value: 180, status: 'NORMAL' }],
  ['2|P009-1|VOC', { type: 'MISSING', startHour: 14, endHour: 17, value: 0, status: 'NORMAL' }],
  ['2|P010-2|SO2', { type: 'EXCEED', startHour: 8, endHour: 10, value: 80, status: 'NORMAL' }],
  ['3|P002-2|SO2', { type: 'EXCEED', startHour: 6, endHour: 9, value: 75, status: 'NORMAL' }],
  ['3|P007-2|SO2', { type: 'JUMP', startHour: 12, endHour: 12, value: 48, status: 'NORMAL' }],
  ['3|P009-2|NH3N', { type: 'CONSTANT', startHour: 10, endHour: 16, value: 18, status: 'NORMAL' }],
  ['3|P008-2|COD', { type: 'EDGE', startHour: 9, endHour: 12, value: 0, status: 'NORMAL' }],
  ['4|P001-2|NOX', { type: 'EXCEED', startHour: 20, endHour: 22, value: 160, status: 'NORMAL' }],
  ['4|P003-1|PM', { type: 'STATUS', startHour: 3, endHour: 5, value: 25, status: 'FAULT' }],
  ['4|P005-2|SO2', { type: 'JUMP', startHour: 16, endHour: 16, value: 48, status: 'NORMAL' }],
  ['5|P004-1|COD', { type: 'CONSTANT', startHour: 8, endHour: 15, value: 110, status: 'NORMAL' }],
  ['5|P005-1|NH3N', { type: 'MISSING', startHour: 0, endHour: 5, value: 0, status: 'NORMAL' }],
  ['5|P010-1|VOC', { type: 'EXCEED', startHour: 11, endHour: 14, value: 95, status: 'NORMAL' }],
  ['5|P009-1|NOX', { type: 'EDGE', startHour: 14, endHour: 17, value: 0, status: 'NORMAL' }],
  ['6|P007-1|SO2', { type: 'EXCEED', startHour: 9, endHour: 12, value: 85, status: 'NORMAL' }],
  ['6|P008-2|COD', { type: 'CONSTANT', startHour: 1, endHour: 8, value: 95, status: 'NORMAL' }],
  ['6|P009-2|NH3N', { type: 'JUMP', startHour: 19, endHour: 19, value: 40, status: 'NORMAL' }],
  ['7|P001-1|PM', { type: 'MISSING', startHour: 12, endHour: 17, value: 0, status: 'NORMAL' }],
  ['7|P002-2|NOX', { type: 'EXCEED', startHour: 7, endHour: 10, value: 150, status: 'NORMAL' }],
  ['7|P003-2|COD', { type: 'CONSTANT', startHour: 4, endHour: 10, value: 88, status: 'NORMAL' }],
  ['0|P001-1|SO2', { type: 'EXCEED', startHour: 9, endHour: 11, value: 85, status: 'NORMAL' }],
  ['0|P002-1|NOX', { type: 'MISSING', startHour: 4, endHour: 8, value: 0, status: 'NORMAL' }],
  ['0|P003-2|COD', { type: 'CONSTANT', startHour: 2, endHour: 7, value: 88, status: 'NORMAL' }],
  ['0|P004-2|PM', { type: 'ZERO', startHour: 1, endHour: 4, value: 0, status: 'NORMAL' }]
])

function epochDay(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

function isNewPoint(pointId) {
  const m = /^P(\d+)-/.exec(pointId)
  return m ? Number(m[1]) >= 11 : false
}

function generatedAnomalyForDay(dateStr, pointId, pollutantCode, chance) {
  const rng = seededRand(hashInt(`${dateStr}|${pointId}|${pollutantCode}|gen`))
  if (Math.floor(rng() * 100) >= chance) return null
  const kind = Math.floor(rng() * 100)
  const type = kind < 36 ? 'EXCEED' : kind < 54 ? 'MISSING' : kind < 70 ? 'CONSTANT'
    : kind < 80 ? 'JUMP' : kind < 88 ? 'STATUS' : kind < 94 ? 'ZERO' : 'EDGE'
  let start = 1, duration = 3
  if (type === 'MISSING') { start = Math.floor(rng() * 16); duration = 4 + Math.floor(rng() * 3) }
  else if (type === 'CONSTANT') { start = 1 + Math.floor(rng() * 14); duration = 6 + Math.floor(rng() * 3) }
  else if (type === 'JUMP') { start = 1 + Math.floor(rng() * 21); duration = 0 }
  else if (type === 'STATUS') { start = 1 + Math.floor(rng() * 18); duration = 3 + Math.floor(rng() * 4) }
  else if (type === 'ZERO') { start = 1 + Math.floor(rng() * 18); duration = 3 + Math.floor(rng() * 3) }
  else if (type === 'EDGE') { start = 1 + Math.floor(rng() * 16); duration = 3 + Math.floor(rng() * 3) }
  else { start = 1 + Math.floor(rng() * 19); duration = 2 + Math.floor(rng() * 4) }
  const end = Math.min(23, start + duration)
  const pol = POLLUTANT_MAP[pollutantCode]
  if (!pol) return null
  let value = 0
  if (type === 'EXCEED') value = round(pol.limit * (1.25 + rng() * 0.5))
  else if (type === 'CONSTANT') value = round(pol.limit * 0.45)
  else if (type === 'JUMP') value = round(pol.limit * 0.85)
  else if (type === 'EDGE') value = round(pol.limit * 0.93)
  const status = type === 'STATUS' ? (rng() < 0.5 ? 'FAULT' : 'CALIBRATION') : 'NORMAL'
  return { type, startHour: start, endHour: end, value, status }
}

function anomalyForDay(dateStr, todayStr, pointId, pollutantCode) {
  const offset = epochDay(todayStr) - epochDay(dateStr)
  if (offset < 0 || offset > 120) return null
  if (offset <= 7) {
    const slot = ((epochDay(dateStr) % 8) + 8) % 8
    const explicit = EXPLICIT_ANOMALIES.get(`${slot}|${pointId}|${pollutantCode}`)
    if (explicit) return explicit
    if (!isNewPoint(pointId)) return null
    return generatedAnomalyForDay(dateStr, pointId, pollutantCode, 10)
  }
  return generatedAnomalyForDay(dateStr, pointId, pollutantCode, 5)
}

function normalValue(pointId, pollutantCode, hour, dateStr) {
  const baseMap = { SO2: 22, NOX: 55, PM: 10, COD: 180, NH3N: 18, VOC: 32 }
  const base = baseMap[pollutantCode] || 20
  const rng = seededRand(hashInt(`${pointId}|${pollutantCode}|${dateStr}|${hour}`))
  const lastChar = pointId.charCodeAt(pointId.length - 1)
  const wave = 0.82 + 0.28 * Math.abs(Math.sin((hour + lastChar) * 0.55))
  const noise = (rng() - 0.5) * base * 0.12
  return Math.max(0.5, round(base * wave + noise))
}

function ruleCodeForAnomaly(type) {
  return ({
    EXCEED: 'R001',
    MISSING: 'R002',
    CONSTANT: 'R003',
    JUMP: 'R004',
    STATUS: 'R005',
    POST_EXCEED_DROP: 'R007',
    ZERO: 'R008',
    EDGE: 'R009'
  })[type] || 'R001'
}

// ---------------- Store ----------------
export class PlatformStore {
  constructor() {
    this.tokens = new Map()
    this.roles = defaultRolePermissions()
    this.features = { jevAssist: true, jevAutoRoute: true }
    this.jevThreshold = 0.8
    this.openDataKey = process.env.OPEN_DATA_KEY || 'national-open-demo-key'

    this.seq = {
      clue: 1,
      event: 1,
      task: 1,
      feedback: 1,
      outbox: 1,
      batch: 1,
      dq: 1,
      label: 1,
      backtest: 1,
      report: 1,
      ai: 1,
      audit: 1,
      pkg: 1,
      dispatch: 1,
      receipt: 1,
      subscriber: 1
    }

    this.enterprises = []
    this.points = []
    this.rules = []
    this.regulations = []
    this.dataSources = []
    this.monitoringByKey = new Map() // `${enterpriseId}|${pointId}|${pollutantCode}` -> Map<dateStr, Array<row>>
    this.customMonitoringOverrides = {} // `${enterpriseId}|${pointId}|${pollutantCode}|${dateStr}` -> Array<row>
    this.clues = []
    this.events = []
    this.aiAssessments = new Map() // clueId -> assessment obj
    this.tasks = []
    this.feedbacks = new Map() // taskNo -> feedback obj
    this.outbox = []
    this.batches = []
    this.dqIssues = []
    this.labels = []
    this.backtests = []
    this.reports = []
    this.riskSnapshots = new Map() // enterpriseId -> Array<snapshot>
    this.auditLogs = []
    this.simulations = []

    this.catalogs = []
    this.subscribers = []
    this.packages = []
    this.dataDispatches = []
    this.dataReceipts = []

    this.persistDir = path.join(ROOT, 'data')
    this.persistPath = path.join(this.persistDir, 'state.json')
    this._persistTimer = null
    this._hydrating = false
    this.lastSavedAt = null

    this.loadOrSeed()
  }

  loadOrSeed() {
    this._hydrating = true
    try {
      this.seed()
      if (fs.existsSync(this.persistPath)) {
        const raw = fs.readFileSync(this.persistPath, 'utf8')
        const snap = JSON.parse(raw)
        if (snap && snap.schemaVersion === 2 && Array.isArray(snap.enterprises) && snap.enterprises.length) {
          this.roles = snap.roles || defaultRolePermissions()
          this.features = snap.features || { jevAssist: true, jevAutoRoute: true }
          this.jevThreshold = typeof snap.jevThreshold === 'number' ? snap.jevThreshold : 0.8
          this.seq = { ...this.seq, ...(snap.seq || {}) }
          this.enterprises = snap.enterprises
          this.points = snap.points || this.points
          this.rules = snap.rules || this.rules
          this.regulations = Array.isArray(snap.regulations) && snap.regulations.length ? snap.regulations : this.regulations
          this.dataSources = snap.dataSources || this.dataSources
          this.clues = snap.clues || []
          this.events = snap.events || []
          this.aiAssessments = new Map((snap.aiAssessments || []).map(([k, v]) => [Number(k), v]))
          this.tasks = snap.tasks || []
          this.feedbacks = new Map(snap.feedbacks || [])
          this.outbox = snap.outbox || []
          this.batches = snap.batches || []
          this.dqIssues = snap.dqIssues || []
          this.labels = snap.labels || []
          this.backtests = snap.backtests || []
          this.reports = snap.reports || []
          this.riskSnapshots = new Map(snap.riskSnapshots || [])
          this.auditLogs = snap.auditLogs || []
          this.simulations = snap.simulations || []
          this.catalogs = snap.catalogs || this.catalogs
          this.subscribers = snap.subscribers || this.subscribers
          this.packages = snap.packages || []
          this.dataDispatches = snap.dataDispatches || []
          this.dataReceipts = snap.dataReceipts || []
          this.customMonitoringOverrides = snap.customMonitoringOverrides || {}
          this.lastSavedAt = snap.savedAt || null

          // Replay simulated/custom monitoring overrides onto the base 30-day matrix
          for (const [compoundKey, rows] of Object.entries(this.customMonitoringOverrides)) {
            const parts = compoundKey.split('|')
            if (parts.length !== 4) continue
            const baseKey = `${parts[0]}|${parts[1]}|${parts[2]}`
            const dateStr = parts[3]
            let byDate = this.monitoringByKey.get(baseKey)
            if (!byDate) {
              byDate = new Map()
              this.monitoringByKey.set(baseKey, byDate)
            }
            byDate.set(dateStr, rows)
          }
        }
      }
    } catch {
      // Fallback cleanly to freshly seeded state if snapshot is corrupt
    } finally {
      this._hydrating = false
    }
  }

  exportSnapshot() {
    return {
      schemaVersion: 2,
      savedAt: fmtDateTimeSec(new Date()),
      roles: this.roles,
      features: this.features,
      jevThreshold: this.jevThreshold,
      seq: this.seq,
      enterprises: this.enterprises,
      points: this.points,
      rules: this.rules,
      regulations: this.regulations,
      dataSources: this.dataSources,
      clues: this.clues,
      events: this.events,
      aiAssessments: [...this.aiAssessments.entries()],
      tasks: this.tasks,
      feedbacks: [...this.feedbacks.entries()],
      outbox: this.outbox,
      batches: this.batches,
      dqIssues: this.dqIssues,
      labels: this.labels,
      backtests: this.backtests,
      reports: this.reports,
      riskSnapshots: [...this.riskSnapshots.entries()],
      auditLogs: this.auditLogs,
      simulations: this.simulations,
      catalogs: this.catalogs,
      subscribers: this.subscribers,
      packages: this.packages,
      dataDispatches: this.dataDispatches,
      dataReceipts: this.dataReceipts,
      customMonitoringOverrides: this.customMonitoringOverrides
    }
  }

  saveSnapshotNow() {
    if (this._hydrating) return
    try {
      fs.mkdirSync(this.persistDir, { recursive: true })
      const snap = this.exportSnapshot()
      const tmpPath = `${this.persistPath}.tmp`
      fs.writeFileSync(tmpPath, JSON.stringify(snap), 'utf8')
      fs.renameSync(tmpPath, this.persistPath)
      this.lastSavedAt = snap.savedAt
    } catch {
      // Non-fatal in read-only environments
    }
  }

  schedulePersist() {
    if (this._hydrating) return
    if (this._persistTimer) clearTimeout(this._persistTimer)
    this._persistTimer = setTimeout(() => {
      this._persistTimer = null
      this.saveSnapshotNow()
    }, 250)
  }

  resetDemoData(operator = '系统管理员') {
    this._hydrating = true
    try {
      this.roles = defaultRolePermissions()
      this.features = { jevAssist: true, jevAutoRoute: true }
      this.jevThreshold = 0.8
      Object.keys(this.seq).forEach(k => { this.seq[k] = 1 })
      this.enterprises = []
      this.points = []
      this.rules = []
      this.regulations = []
      this.dataSources = []
      this.monitoringByKey = new Map()
      this.customMonitoringOverrides = {}
      this.clues = []
      this.events = []
      this.aiAssessments = new Map()
      this.tasks = []
      this.feedbacks = new Map()
      this.outbox = []
      this.batches = []
      this.dqIssues = []
      this.labels = []
      this.backtests = []
      this.reports = []
      this.riskSnapshots = new Map()
      this.auditLogs = []
      this.simulations = []
      this.catalogs = []
      this.subscribers = []
      this.packages = []
      this.dataDispatches = []
      this.dataReceipts = []
      this.seed()
    } finally {
      this._hydrating = false
    }
    this.audit(operator, 'RESET_DEMO_DATA', 'SYSTEM', 'all', '恢复默认演示数据集并重建 30 天监测与事件基线')
    this.saveSnapshotNow()
  }

  seed() {
    const today = fmtDate(new Date())
    const nowStr = fmtDateTime(new Date())

    // 1. Rules
    this.rules = RAW_RULES.map(r => ({
      ruleCode: r.code,
      name: r.name,
      category: r.category,
      riskType: r.riskType,
      granularity: r.granularity,
      windowHours: r.windowHours,
      thresholdExpr: r.thresholdExpr,
      enabled: Boolean(r.enabled),
      autoJudge: Boolean(r.autoJudge),
      version: r.version || 'v2.0',
      description: r.description,
      legalBasis: r.legalBasis,
      standardRef: r.standardRef,
      evidenceRequired: Array.isArray(r.evidenceRequired) ? r.evidenceRequired.join('；') : (r.evidenceRequired || ''),
      exclusionConditions: Array.isArray(r.exclusionConditions) ? r.exclusionConditions.join('；') : (r.exclusionConditions || ''),
      disposition: r.disposition,
      severityDefault: r.severityDefault,
      confidenceBase: r.confidenceBase,
      dataDeps: r.dataDeps,
      sortNo: r.sortNo
    }))

    // 1b. Dynamic Regulations Knowledge Base
    this.regulations = REGULATIONS.map((r, idx) => ({
      ...r,
      custom: false,
      category: /^(HJ|GB|DB)/.test(String(r.law || '').trim()) || String(r.law || '').includes('标准') ? '技术标准与限值' : '法律法规与管理办法',
      sortNo: idx + 1
    }))

    // 2. Enterprises & Points
    this.enterprises = RAW_ENTERPRISES.map(e => ({
      id: e[0], name: e[1], industry: e[2], region: e[3], managementLevel: e[4], creditCode: e[5],
      address: e[6], legalRepresentative: e[7], contactName: e[8], contactPhone: e[9],
      longitude: e[10], latitude: e[11], productionStatus: e[12], permitNo: e[13],
      status: 'ACTIVE', remark: '', riskScore: 0, riskLevel: 'A', updatedAt: nowStr
    }))

    this.points = RAW_POINTS.map(p => ({
      id: p[0], enterpriseId: p[1], outletName: p[2], pointName: p[3],
      pointType: p[4], pollutants: [...p[5]], status: 'NORMAL', updatedAt: nowStr
    }))

    // 3. Data Sources
    this.dataSources = [{
      id: 'MOCK-SOURCE',
      name: '北京市固定污染源模拟数据源',
      sourceType: 'MOCK',
      baseUrl: 'http://127.0.0.1:3000/mock-source/v1',
      authType: 'AppKey/HMAC',
      enabled: true,
      version: 'v1',
      description: '独立模拟源，后续可切换真实监测平台接口',
      updatedAt: nowStr
    }]

    // 4. Seed 30 days of monitoring data, clues, events, DQ issues, labels
    const historyDays = 30
    const expectedPerDay = this.totalExpectedPerDay()
    let totalInserted = 0
    for (let offset = historyDays; offset >= 0; offset--) {
      const dateStr = addDays(today, -offset)
      const batchNo = offset === 0 ? `CB${dateStr.replace(/-/g, '')}080001` : `SEED-${dateStr.replace(/-/g, '')}`
      const inserted = this.generateAndStoreDay(dateStr, today, batchNo)
      totalInserted += inserted
      this.syncLabelsForDate(dateStr, today)
      this.recordQualityForDate(batchNo, dateStr)
      this.runRulesForDate(dateStr, today, batchNo)
      this.rebuildEventsForDate(dateStr)

      if (offset <= 7) {
        const failed = offset === 4 ? 2 : 0
        this.batches.push({
          id: this.seq.batch++,
          batchNo,
          bizDate: dateStr,
          source: offset === 0 ? 'MOCK-API' : 'MOCK-SEED',
          status: failed > 0 ? 'PARTIAL' : 'SUCCESS',
          expectedCount: expectedPerDay,
          receivedCount: inserted,
          successCount: inserted - failed,
          failedCount: failed,
          startedAt: `${dateStr} 08:00:02`,
          finishedAt: `${dateStr} 08:00:05`,
          message: failed > 0 ? '部分排口存在传输延迟，已标记异常' : '按业务日期完成采集与规则扫描',
          originalBatchNo: null
        })
      }
    }
    this.batches.unshift({
      id: this.seq.batch++,
      batchNo: `SEED-INIT-${today.replace(/-/g, '')}`,
      bizDate: addDays(today, -1),
      source: 'MOCK-SEED',
      status: 'SUCCESS',
      expectedCount: expectedPerDay * historyDays,
      receivedCount: totalInserted,
      successCount: totalInserted,
      failedCount: 0,
      startedAt: `${today} 07:55:00`,
      finishedAt: `${today} 07:55:04`,
      message: `初始化 ${historyDays} 天模拟监测数据，含历史异常与业务链`,
      originalBatchNo: null
    })

    // 5. Seed realistic business chain (confirmed/revoked/tasks/feedback/closed/overdue)
    this.seedBusinessChain(today)

    // 6. Run deterministic fast AI + heuristic JEV assessments for historical & recent clues
    // Leave a handful of today's clues as aiStatus='NONE' so analyst workbench shows pending items!
    const todayPrefix = today
    let todayUnassessed = 0
    for (const clue of this.clues) {
      if (clue.startTime.startsWith(todayPrefix) && clue.status === 'PENDING' && todayUnassessed < 4) {
        todayUnassessed++
        continue
      }
      this.assessClueSync(clue.id)
    }

    // 7. Rebuild events & enterprise risk profiles
    for (let offset = historyDays; offset >= 0; offset--) {
      this.rebuildEventsForDate(addDays(today, -offset))
    }
    this.rebuildRiskForAll(today)

    // 8. Seed backtest run & inspection reports
    this.runBacktest(addDays(today, -7), today, 'system')
    this.seedReports()

    // 9. Seed National Data Hub catalogs, subscribers & initial packages
    this.seedDataHub(today)
  }

  totalExpectedPerDay() {
    return this.points.reduce((acc, p) => acc + p.pollutants.length * 24, 0)
  }

  generateDayRows(dateStr, todayStr = fmtDate(new Date())) {
    const rows = []
    for (const point of this.points) {
      for (const pollutantCode of point.pollutants) {
        const pol = POLLUTANT_MAP[pollutantCode]
        const anom = anomalyForDay(dateStr, todayStr, point.id, pollutantCode)
        for (let hour = 0; hour < 24; hour++) {
          const activeAnom = anom && hour >= anom.startHour && hour <= anom.endHour ? anom : null
          if (activeAnom && activeAnom.type === 'MISSING') continue
          let value = normalValue(point.id, pollutantCode, hour, dateStr)
          let status = 'NORMAL'
          if (activeAnom) {
            if (activeAnom.type === 'EXCEED' || activeAnom.type === 'CONSTANT') value = activeAnom.value
            else if (activeAnom.type === 'JUMP' && hour === activeAnom.startHour) value = activeAnom.value
            else if (activeAnom.type === 'STATUS') status = activeAnom.status
            else if (activeAnom.type === 'ZERO') value = 0
            else if (activeAnom.type === 'EDGE') value = round(pol.limit * 0.93)
          }
          const hVal = hashInt(`${point.id}|${hour}|${dateStr}`)
          const flow = point.pointType === '废水'
            ? round(80 + Math.abs(Math.sin(hVal % 97)) * 220)
            : round(2200 + Math.abs(Math.sin(hVal % 89)) * 3800)
          rows.push({
            enterpriseId: point.enterpriseId,
            pointId: point.id,
            pollutantCode,
            bizDate: dateStr,
            hour,
            monitorTime: `${dateStr}T${pad2(hour)}:00:00`,
            time: `${dateStr} ${pad2(hour)}:00`,
            measuredValue: round(value),
            convertedValue: round(value * 1.05),
            flowValue: flow,
            dataStatus: status
          })
        }
      }
    }
    return rows
  }

  generateAndStoreDay(dateStr, todayStr, batchNo) {
    const rows = this.generateDayRows(dateStr, todayStr)
    for (const r of rows) {
      const key = `${r.enterpriseId}|${r.pointId}|${r.pollutantCode}`
      let byDate = this.monitoringByKey.get(key)
      if (!byDate) {
        byDate = new Map()
        this.monitoringByKey.set(key, byDate)
      }
      let arr = byDate.get(dateStr)
      if (!arr) {
        arr = []
        byDate.set(dateStr, arr)
      }
      // Overwrite hour if exists
      const idx = arr.findIndex(x => x.hour === r.hour)
      const stored = { ...r, batchNo }
      if (idx >= 0) arr[idx] = stored
      else arr.push(stored)
    }
    return rows.length
  }

  syncLabelsForDate(dateStr, todayStr) {
    this.labels = this.labels.filter(l => l.bizDate !== dateStr)
    for (const point of this.points) {
      for (const pollutantCode of point.pollutants) {
        const anom = anomalyForDay(dateStr, todayStr, point.id, pollutantCode)
        if (!anom) continue
        const pol = POLLUTANT_MAP[pollutantCode]
        const ruleCode = ruleCodeForAnomaly(anom.type)
        const expectedSeverity = anom.type === 'STATUS' ? 'HIGH'
          : anom.type === 'EDGE' ? 'LOW'
            : (anom.type === 'EXCEED' && anom.value >= pol.limit * 1.3 ? 'HIGH' : 'MEDIUM')
        const baseDesc = `${point.pointName} ${pol.name} ${anom.type} ${anom.startHour}:00-${anom.endHour}:00`
        this.labels.push({
          id: this.seq.label++,
          bizDate: dateStr,
          enterpriseId: point.enterpriseId,
          pointId: point.id,
          pollutantCode,
          ruleCode,
          anomalyType: anom.type,
          startHour: anom.startHour,
          endHour: anom.endHour,
          expectedSeverity,
          scenario: anom.type,
          description: baseDesc
        })
        if (anom.type === 'EXCEED' && anom.endHour < 23) {
          this.labels.push({
            id: this.seq.label++,
            bizDate: dateStr,
            enterpriseId: point.enterpriseId,
            pointId: point.id,
            pollutantCode,
            ruleCode: 'R007',
            anomalyType: 'POST_EXCEED_DROP',
            startHour: anom.endHour + 1,
            endHour: anom.endHour + 1,
            expectedSeverity: 'MEDIUM',
            scenario: 'POST_EXCEED_DROP',
            description: `${baseDesc}；次小时骤降`
          })
        }
      }
    }
  }

  recordQualityForDate(batchNo, dateStr) {
    const nowStr = fmtDateTime(new Date())
    for (const point of this.points) {
      for (const pollutantCode of point.pollutants) {
        const key = `${point.enterpriseId}|${point.id}|${pollutantCode}`
        const dayRows = this.monitoringByKey.get(key)?.get(dateStr) || []
        const missing = 24 - dayRows.length
        if (missing > 0) {
          const exists = this.dqIssues.find(q =>
            q.monitorDate === dateStr && q.pointId === point.id && q.pollutantCode === pollutantCode && q.issueType === 'MISSING')
          if (!exists) {
            this.dqIssues.push({
              id: this.seq.dq++,
              batchNo,
              monitorDate: dateStr,
              enterpriseId: point.enterpriseId,
              pointId: point.id,
              pollutantCode,
              issueType: 'MISSING',
              severity: missing >= 6 ? 'ERROR' : 'WARN',
              detail: `${point.pointName} ${pollutantCode} 应收 24 小时，实收 ${dayRows.length} 小时，缺失 ${missing} 小时`,
              status: 'OPEN',
              createdAt: nowStr
            })
          }
        }
      }
    }
  }

  runRulesForDate(dateStr, todayStr, batchNo) {
    const enabledCodes = new Set(this.rules.filter(r => r.enabled).map(r => r.ruleCode))
    const ruleMap = Object.fromEntries(this.rules.map(r => [r.ruleCode, r]))
    let added = 0
    for (const point of this.points) {
      for (const pollutantCode of point.pollutants) {
        const pol = POLLUTANT_MAP[pollutantCode]
        const anom = anomalyForDay(dateStr, todayStr, point.id, pollutantCode)
        if (!anom) continue
        const key = `${point.enterpriseId}|${point.id}|${pollutantCode}`
        const dayRows = this.monitoringByKey.get(key)?.get(dateStr) || []
        const completeness = Math.round((dayRows.length / 24) * 100)

        const pushClue = (ruleCode, startH, endH, triggerVal, thresholdVal, severity, values) => {
          if (!enabledCodes.has(ruleCode)) return
          const fp = `${ruleCode}|${point.id}|${pollutantCode}|${dateStr}|${startH}`
          if (this.clues.some(c => c.fingerprint === fp)) return
          const rMeta = ruleMap[ruleCode]
          const baseCred = rMeta?.confidenceBase || 78
          const id = this.seq.clue++
          this.clues.push({
            id,
            clueNo: `CL${dateStr.replace(/-/g, '')}${String(id).padStart(4, '0')}`,
            enterpriseId: point.enterpriseId,
            pointId: point.id,
            pollutantCode,
            ruleCode,
            ruleName: rMeta?.name || ruleCode,
            severity,
            startTime: `${dateStr} ${pad2(startH)}:00`,
            endTime: `${dateStr} ${pad2(endH)}:59`,
            triggerValue: round(triggerVal),
            thresholdValue: round(thresholdVal),
            evidence: {
              ruleCode,
              ruleName: rMeta?.name || ruleCode,
              summary: `${point.pointName} ${pol.name} ${rMeta?.name || ruleCode}（${pad2(startH)}:00-${pad2(endH)}:59）`,
              values
            },
            fingerprint: fp,
            status: 'PENDING',
            source: 'AUTO',
            credibility: Math.min(98, Math.max(45, baseCred - (100 - completeness) / 5 | 0)),
            credibilityFactors: {
              ruleBase: baseCred,
              dataCompleteness: completeness,
              durationHours: endH - startH + 1
            },
            aiStatus: 'NONE',
            eventId: null,
            batchNo,
            createdAt: `${dateStr} ${pad2(Math.min(23, endH + 1))}:05:00`
          })
          added++
        }

        const ruleCode = ruleCodeForAnomaly(anom.type)
        if (anom.type === 'EXCEED') {
          const sev = anom.value >= pol.limit * 1.3 ? 'HIGH' : 'MEDIUM'
          const vals = []
          for (let h = anom.startHour; h <= anom.endHour; h++) {
            vals.push(`${dateStr} ${pad2(h)}:00 实测 ${anom.value} ${pol.unit}（限值 ${pol.limit} ${pol.unit}，超标 ${round(anom.value / pol.limit, 2)} 倍）`)
          }
          pushClue('R001', anom.startHour, anom.endHour, anom.value, pol.limit, sev, vals)
          if (anom.endHour < 23) {
            const nextH = anom.endHour + 1
            const nextRow = dayRows.find(r => r.hour === nextH)
            const nextVal = nextRow ? nextRow.measuredValue : round(pol.limit * 0.45)
            const dropPct = round((1 - nextVal / anom.value) * 100, 1)
            pushClue('R007', nextH, nextH, nextVal, round(pol.limit * 0.7), 'MEDIUM', [
              `${dateStr} ${pad2(anom.endHour)}:00 超标值 ${anom.value} ${pol.unit} → ${pad2(nextH)}:00 骤降至 ${nextVal} ${pol.unit}（降幅 ${dropPct}%）`
            ])
          }
        } else if (anom.type === 'MISSING') {
          const missingCount = anom.endHour - anom.startHour + 1
          pushClue('R002', anom.startHour, anom.endHour, missingCount, 3, missingCount >= 6 ? 'MEDIUM' : 'LOW', [
            `${dateStr} ${pad2(anom.startHour)}:00-${pad2(anom.endHour)}:00 连续缺失 ${missingCount} 小时数据，未见停运报备`
          ])
        } else if (anom.type === 'CONSTANT') {
          const dur = anom.endHour - anom.startHour + 1
          pushClue('R003', anom.startHour, anom.endHour, anom.value, dur, 'MEDIUM', [
            `${dateStr} ${pad2(anom.startHour)}:00-${pad2(anom.endHour)}:00 连续 ${dur} 小时恒定为 ${anom.value} ${pol.unit}`
          ])
        } else if (anom.type === 'JUMP') {
          pushClue('R004', anom.startHour, anom.endHour, anom.value, round(pol.limit * 0.45), 'MEDIUM', [
            `${dateStr} ${pad2(anom.startHour)}:00 监测值突变为 ${anom.value} ${pol.unit}，环比变化率超过 100%`
          ])
        } else if (anom.type === 'STATUS') {
          pushClue('R005', anom.startHour, anom.endHour, anom.value, 0, 'HIGH', [
            `${dateStr} ${pad2(anom.startHour)}:00-${pad2(anom.endHour)}:00 设备标记为 ${anom.status}，但实测值持续非零（${anom.value} ${pol.unit}）`
          ])
        } else if (anom.type === 'ZERO') {
          pushClue('R008', anom.startHour, anom.endHour, 0, 0, 'MEDIUM', [
            `${dateStr} ${pad2(anom.startHour)}:00-${pad2(anom.endHour)}:00 生产与流量正常时浓度持续为 0 ${pol.unit}`
          ])
        } else if (anom.type === 'EDGE') {
          const edgeVal = round(pol.limit * 0.93)
          pushClue('R009', anom.startHour, anom.endHour, edgeVal, pol.limit, 'LOW', [
            `${dateStr} ${pad2(anom.startHour)}:00-${pad2(anom.endHour)}:00 连续贴近限值 93%（${edgeVal}/${pol.limit} ${pol.unit}），波动率低于 3%`
          ])
        }
      }
    }
    return added
  }

  deriveEventStatus(clues) {
    const set = new Set(clues.map(c => c.status))
    if (clues.every(c => c.status === 'CLOSED' || c.status === 'REVOKED')) return 'CLOSED'
    if (set.has('FEEDBACK')) return 'FEEDBACK'
    if (set.has('DISPATCHED') || set.has('IN_PROGRESS')) return 'DISPATCHED'
    if (set.has('CONFIRMED')) return 'CONFIRMED'
    return 'PENDING'
  }

  severityWeight(s) {
    return s === 'HIGH' ? 3 : s === 'MEDIUM' ? 2 : 1
  }

  rebuildEventsForDate(dateStr) {
    const dayClues = this.clues.filter(c => c.startTime.startsWith(dateStr))
    for (const clue of dayClues) {
      if (clue.eventId != null) continue
      const key = `${clue.enterpriseId}|${clue.pointId}|${clue.pollutantCode}|${dateStr}`
      let ev = this.events.find(e => e.eventKey === key)
      if (!ev) {
        const id = this.seq.event++
        const pol = POLLUTANT_MAP[clue.pollutantCode]
        ev = {
          id,
          eventNo: `EV${dateStr.replace(/-/g, '')}${String(id).padStart(4, '0')}`,
          eventKey: key,
          enterpriseId: clue.enterpriseId,
          pointId: clue.pointId,
          pollutantCode: clue.pollutantCode,
          startTime: clue.startTime,
          endTime: clue.endTime,
          title: `${pol?.name || clue.pollutantCode} 待汇总事件`,
          clueCount: 0,
          maxSeverity: 'MEDIUM',
          priority: 'P3',
          riskScore: 0,
          credibility: 60,
          status: 'PENDING'
        }
        this.events.push(ev)
      }
      clue.eventId = ev.id
    }

    const byEvent = new Map()
    for (const clue of dayClues) {
      if (clue.eventId == null) continue
      if (!byEvent.has(clue.eventId)) byEvent.set(clue.eventId, [])
      byEvent.get(clue.eventId).push(clue)
    }

    for (const [eventId, list] of byEvent.entries()) {
      const ev = this.events.find(e => e.id === eventId)
      if (!ev) continue
      const maxSeverity = list.reduce((a, b) => this.severityWeight(a) >= this.severityWeight(b.severity) ? a : b.severity, 'LOW')
      const credibility = Math.round(list.reduce((s, c) => s + c.credibility, 0) / list.length)
      const startTime = list.map(c => c.startTime).sort()[0]
      const endTime = list.map(c => c.endTime).sort().slice(-1)[0]
      const ruleNames = [...new Set(list.map(c => c.ruleName))].slice(0, 3)
      const pol = POLLUTANT_MAP[ev.pollutantCode]
      let title = `${pol?.name || ev.pollutantCode} ${ruleNames.join('、')}`
      if (list.length > 1) title += `（${list.length} 条证据）`
      if (ev.eventKey.includes('|split-')) title = `拆分事件：${title}`
      const ent = this.enterprises.find(e => e.id === ev.enterpriseId)
      const priority = maxSeverity === 'HIGH' && credibility >= 65 ? 'P1'
        : (maxSeverity === 'HIGH' || (maxSeverity === 'MEDIUM' && credibility >= 55) ? 'P2' : 'P3')

      ev.startTime = startTime
      ev.endTime = endTime
      ev.title = title
      ev.clueCount = list.length
      ev.maxSeverity = maxSeverity
      ev.priority = priority
      ev.riskScore = ent?.riskScore || 0
      ev.credibility = credibility
      ev.status = this.deriveEventStatus(list)
    }

    // Remove empty events
    const ownedEventIds = new Set(this.clues.map(c => c.eventId).filter(Boolean))
    this.events = this.events.filter(e => !e.startTime.startsWith(dateStr) || ownedEventIds.has(e.id))
  }

  seedBusinessChain(today) {
    const cutoffPending = addDays(today, -2) // Keep recent 2-3 days mostly pending for live workbench demo!
    const now = new Date()
    let idx = 0

    for (const clue of this.clues) {
      const bizDate = clue.startTime.slice(0, 10)
      idx++
      const r = hashInt(`chain|${clue.id}|${bizDate}`) % 100

      if (bizDate >= cutoffPending) {
        // Keep ~60% pending, rest distributed across active statuses so all workbench modules have items
        if (r < 55) continue
        if (r < 68) {
          clue.status = 'CONFIRMED'
          this.createSeedTask(clue, 'PENDING_DISPATCH', now, 24)
        } else if (r < 80) {
          clue.status = 'DISPATCHED'
          this.createSeedTask(clue, 'DISPATCHED', now, r % 2 === 0 ? -8 : 16)
        } else if (r < 90) {
          clue.status = 'IN_PROGRESS'
          this.createSeedTask(clue, 'IN_PROGRESS', now, r % 2 === 0 ? -4 : 12)
        } else {
          clue.status = 'FEEDBACK'
          this.createSeedTask(clue, 'FEEDBACK', now, 10, '属实，已现场责令整改')
        }
        continue
      }

      // Older historical clues
      if (r < 14) {
        clue.status = 'REVOKED'
      } else if (r < 78) {
        clue.status = 'CLOSED'
        const fbRes = r < 24 ? '不属实，设备校准期间数据' : r < 40 ? '部分属实，已督促运维整改' : '属实，已固定证据并责令整改'
        this.createSeedTask(clue, 'CLOSED', now, -48, fbRes)
      } else if (r < 88) {
        clue.status = 'FEEDBACK'
        this.createSeedTask(clue, 'FEEDBACK', now, -12, '属实，现场复核存在治理设施加药不足')
      } else if (r < 94) {
        clue.status = 'DISPATCHED'
        this.createSeedTask(clue, 'DISPATCHED', now, -18) // overdue for SLA demo!
      } else {
        clue.status = 'CONFIRMED'
        this.createSeedTask(clue, 'PENDING_DISPATCH', now, 12)
      }
    }
  }

  createSeedTask(clue, status, now, dueOffsetHours, feedbackResult = null) {
    const id = this.seq.task++
    const pol = POLLUTANT_MAP[clue.pollutantCode]
    const pt = this.points.find(p => p.id === clue.pointId)
    const bizDate = clue.startTime.slice(0, 10)
    const taskNo = `TSK-${bizDate.replace(/-/g, '')}-${String(id).padStart(4, '0')}`
    const dueDate = new Date(now.getTime() + dueOffsetHours * 3600 * 1000)
    const dispatchedAt = status !== 'PENDING_DISPATCH' ? `${bizDate} 14:30` : null
    const feedbackAt = (status === 'FEEDBACK' || status === 'CLOSED') ? `${bizDate} 16:45` : null
    const closedAt = status === 'CLOSED' ? `${bizDate} 18:10` : null
    const externalNo = dispatchedAt ? `EXT-${taskNo}` : null

    const task = {
      id,
      taskNo,
      clueId: clue.id,
      eventId: clue.eventId,
      enterpriseId: clue.enterpriseId,
      title: `${pol?.name || clue.pollutantCode} · ${clue.ruleName} · ${pt?.pointName || clue.pointId}`,
      status,
      assignee: id % 2 === 0 ? '现场核查一组' : '现场核查二组',
      externalNo,
      slaHours: 24,
      urgeCount: dueOffsetHours < 0 && status !== 'CLOSED' ? 1 : 0,
      dueAt: fmtDateTime(dueDate),
      dueTs: dueDate.getTime(),
      dispatchedAt,
      feedbackAt,
      closedAt,
      createdAt: `${bizDate} 13:20`
    }
    this.tasks.push(task)

    if (dispatchedAt) {
      const failOutbox = status === 'DISPATCHED' && id % 17 === 0
      this.outbox.push({
        id: this.seq.outbox++,
        messageNo: `MSG-SEED-${id}`,
        taskId: id,
        taskNo,
        target: 'mobile-h5',
        status: failOutbox ? 'FAILED' : 'SENT',
        retryCount: failOutbox ? 1 : 0,
        requestJson: JSON.stringify({ taskNo, enterpriseId: clue.enterpriseId, target: 'mobile-h5' }),
        responseJson: failOutbox ? JSON.stringify({ accepted: false, error: '移动端回执超时' }) : JSON.stringify({ accepted: true, receiptNo: `RCP-${id}` }),
        createdAt: `${dispatchedAt}:00`,
        updatedAt: `${dispatchedAt}:00`
      })
    }

    if (feedbackResult) {
      const ent = this.enterprises.find(e => e.id === clue.enterpriseId)
      this.feedbacks.set(taskNo, {
        id: this.seq.feedback++,
        feedbackNo: `FB-${taskNo}`,
        taskId: id,
        taskNo,
        inspector: '李现场',
        result: feedbackResult,
        problem: feedbackResult.includes('不属实')
          ? '现场核查设备校准台账完整，属例行标气校准期间数据波动。'
          : `现场检查 ${pt?.pointName || ''} 治理设施运行参数与在线监测数据存在偏差，已固定原始台账。`,
        disposal: feedbackResult.includes('不属实')
          ? '已核实运维记录，建议按无效时段标记归档。'
          : '已下达现场整改通知，要求企业复核治理设施加药及监测仪表量程。',
        attachmentUrl: null,
        watermark: `${ent?.name || ''} | ${pt?.pointName || ''} | ${feedbackAt}`,
        latitude: ent?.latitude || 39.92,
        longitude: ent?.longitude || 116.40,
        submittedAt: `${feedbackAt}:00`
      })
    }
  }

  // ---------------- AI / JEV Assessment ----------------
  selectCitations(ruleCode, pollutantCode) {
    const source = this.regulations.length ? this.regulations : REGULATIONS
    const candidates = source.filter(r =>
      Array.isArray(r.ruleCodes) && r.ruleCodes.includes(ruleCode) &&
      Array.isArray(r.pollutants) && r.pollutants.includes(pollutantCode)
    )
    const isStandard = (law = '') => /^(HJ|GB|DB)/.test(law.trim()) || law.includes('标准')
    const selected = []
    for (const r of candidates) {
      if (isStandard(r.law) && selected.length < 1) selected.push(r)
    }
    for (const r of candidates) {
      if (!isStandard(r.law) && !selected.includes(r) && selected.length < 3) selected.push(r)
    }
    for (const r of candidates) {
      if (!selected.includes(r) && selected.length < 3) selected.push(r)
    }
    return selected.map(r => ({
      id: r.id, law: r.law, clause: r.clause, title: r.title,
      effectiveDate: r.effectiveDate, quote: r.text
    }))
  }

  evidenceGaps(ruleCode) {
    const map = {
      R001: ['治理设施运行记录', '现场执法监测或手工比对结果', '企业端标记原始记录'],
      R002: ['数采仪和传输链路日志', '停运或检修报备', '补遗凭证'],
      R003: ['校准和比对记录', '传感器参数日志', '生产工况台账'],
      R004: ['分钟数据或原始报文', '治理设施启停记录', '校准维修记录'],
      R005: ['企业端标记记录', '生产台账', '视频监控'],
      R007: ['DCS和阀门动作记录', '治理设施运行记录', '视频监控'],
      R008: ['检出限和零点校准记录', '现场比对结果', '采样系统检查记录'],
      R009: ['治理设施参数和加药记录', '历史分布', '质控比对结果']
    }
    return map[ruleCode] || ['现场核查记录', '原始监测记录', '运维台账']
  }

  suggestions(ruleCode) {
    const map = {
      R001: ['核查异常时段生产负荷、治理设施运行记录和自动监测校准记录', '复核监测设备量程、采样管路和比对试验结果', '必要时开展现场采样比对，固定超标证据'],
      R002: ['核查数采仪、传输链路和设备运行状态，确认缺失原因', '调取缺失时段生产记录、运维记录和补录凭证', '检查停运、故障标记是否与实际一致'],
      R003: ['核查传感器状态、量程设置、校准和运维记录', '比对企业历史数据、工况和治理设施运行情况', '排查数据造假、设备故障或参数被固定的可能'],
      R004: ['核查突变前后生产工况、治理设施启停和仪表状态', '复核自动监测设备校准、比对和故障记录', '必要时调取原始报文和现场照片核对'],
      R005: ['核实生产设施、治理设施和监测设备的实际运行状态', '检查停运、故障、校准标记是否与台账一致', '对矛盾时段开展现场核查并留存影像证据'],
      R007: ['调取超标前后 DCS、阀门动作和治理设施运行记录', '核查是否存在旁路、稀释、临时停产或人为干预', '比对视频、用电和运维记录，固定电子证据'],
      R008: ['核查仪表零点、量程、采样系统和校准记录', '确认同步流量和生产状态，排除停运或低浓度情形', '必要时开展现场比对并保存原始记录'],
      R009: ['核查治理设施调控逻辑、加药和喷淋记录', '调取参数修改日志，排除人为卡边控制', '结合历史分布和质控比对，不能仅凭卡边认定违法']
    }
    return map[ruleCode] || ['核查监测数据有效性', '核实现场工况和治理设施运行情况']
  }

  historicalCases(clue) {
    return this.clues
      .filter(c =>
        c.id !== clue.id &&
        c.ruleCode === clue.ruleCode &&
        c.pollutantCode === clue.pollutantCode &&
        c.startTime < clue.startTime &&
        ['REVOKED', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS', 'FEEDBACK', 'CLOSED'].includes(c.status)
      )
      .sort((a, b) => b.startTime.localeCompare(a.startTime))
      .slice(0, 3)
      .map(c => {
        const ent = this.enterprises.find(e => e.id === c.enterpriseId)
        const pol = POLLUTANT_MAP[c.pollutantCode]
        const task = this.tasks.find(t => t.clueId === c.id)
        const fb = task ? this.feedbacks.get(task.taskNo) : null
        const fbRes = fb?.result || ''
        const outcome = c.status === 'REVOKED' ? '人工撤销'
          : fbRes.includes('不属实') ? '现场反馈不属实'
            : fbRes.includes('部分属实') ? '现场反馈部分属实'
              : '人工确认线索成立'
        return {
          id: c.id,
          status: c.status,
          outcome,
          feedbackResult: fbRes,
          summary: `${c.startTime.slice(0, 10)} · ${ent?.name || ''} · ${pol?.name || c.pollutantCode} ${c.ruleName} · 触发 ${c.triggerValue}，阈值 ${c.thresholdValue} · ${outcome}`
        }
      })
  }

  buildHeuristicJev(clue, historyCases) {
    if (!this.features.jevAssist) {
      return { engine: 'unavailable', calibrated: false, fellBack: true, fallbackReason: 'JEV 辅助判断已在系统设置中关闭' }
    }
    const baseProb = clue.severity === 'HIGH' ? 0.86 : clue.severity === 'MEDIUM' ? 0.72 : 0.56
    const jitter = ((hashInt(`jev|${clue.id}`) % 18) - 9) / 100
    const prob = round(Math.min(0.96, Math.max(0.24, baseProb + jitter)), 3)
    const verdict = prob >= 0.5 ? 'true' : 'false'
    const conf = round(Math.max(prob, 1 - prob), 3)
    const canAuto = this.features.jevAutoRoute && (prob >= this.jevThreshold || prob <= 1 - this.jevThreshold)
    const routing = canAuto ? 'auto' : 'review'
    const scoreVal = prob >= 0.85 ? 4 : prob >= 0.72 ? 3 : prob >= 0.55 ? 2 : prob >= 0.4 ? 1 : 0
    const legend = ['低', '较低', '中等', '较高', '高']
    const selectedId = prob >= 0.68 ? 'onsite' : prob >= 0.45 ? 'evidence' : 'invalid'
    const selectedLabel = selectedId === 'onsite' ? '转办现场核查' : selectedId === 'evidence' ? '补充材料后再研判' : '判定数据无效并关闭'

    const out = {
      engine: 'heuristic',
      calibrated: false,
      fellBack: false,
      latencyMs: 6 + (hashInt(`lat|${clue.id}`) % 14),
      threshold: round(this.jevThreshold, 2),
      risk: { probability: prob, verdict, confidence: conf, routing },
      action: {
        selectedId,
        selectedLabel,
        confidence: round(Math.min(0.94, conf * 0.96), 3),
        routing,
        probabilities: [
          { label: '转办现场核查', probability: round(prob * 0.85, 3) },
          { label: '补充材料后再研判', probability: round((1 - prob * 0.85) * 0.65, 3) },
          { label: '判定数据无效并关闭', probability: round((1 - prob * 0.85) * 0.35, 3) }
        ]
      },
      level: {
        value: scoreVal,
        label: legend[scoreVal],
        min: 0,
        max: 4,
        confidence: round(Math.min(0.92, conf * 0.92), 3),
        routing,
        probabilities: legend.map((label, v) => ({
          value: v,
          label,
          probability: round(v === scoreVal ? 0.64 : Math.abs(v - scoreVal) === 1 ? 0.14 : 0.04, 3)
        }))
      },
      autoCount: routing === 'auto' ? 3 : 0,
      reviewCount: routing === 'auto' ? 0 : 3,
      routing
    }
    if (!this.features.jevAutoRoute) out.autoRouteDisabled = true
    if (historyCases.length > 0) out.historyCases = historyCases
    return out
  }

  buildAssessmentContent(clue, jev, historyCases) {
    const ent = this.enterprises.find(e => e.id === clue.enterpriseId)
    const pt = this.points.find(p => p.id === clue.pointId)
    const pol = POLLUTANT_MAP[clue.pollutantCode]
    const rule = this.rules.find(r => r.ruleCode === clue.ruleCode) || {}
    const citations = this.selectCitations(clue.ruleCode, clue.pollutantCode)
    const refusal = citations.length === 0
    const gaps = this.evidenceGaps(clue.ruleCode)
    const evidenceValues = clue.evidence?.values || []
    const completeness = clue.credibilityFactors?.dataCompleteness || 85

    const ruleAssessment = {
      ruleCode: clue.ruleCode,
      ruleName: rule.name || clue.ruleName,
      riskType: rule.riskType || '数据异常',
      autoJudge: Boolean(rule.autoJudge),
      triggerCondition: rule.thresholdExpr || '',
      triggerMatched: true,
      legalBasis: rule.legalBasis || '',
      standardRef: rule.standardRef || pol?.standardRef || '',
      evidenceRequired: (rule.evidenceRequired || '').split('；').filter(Boolean),
      evidencePresent: [
        `触发值 ${clue.triggerValue}，阈值 ${clue.thresholdValue}`,
        ...(evidenceValues.length ? [`证据快照 ${evidenceValues.length} 条`] : []),
        `数据完整度 ${completeness}%`
      ],
      evidenceGaps: gaps,
      exclusionConditions: (rule.exclusionConditions || '').split('；').filter(Boolean),
      exclusionCheck: '线索层面未发现已标记无效的排除情形；仍需调取原始标记、运维和工况记录核实。',
      conclusion: refusal ? 'EVIDENCE_INSUFFICIENT' : 'RULE_HIT_PENDING_VERIFICATION',
      conclusionLabel: refusal ? '证据不足，暂不定性' : '规则命中，待现场核查',
      suggestedDisposition: rule.disposition || '核查数据有效性与现场工况',
      severityDefault: rule.severityDefault || clue.severity,
      confidenceBase: rule.confidenceBase || 75,
      dataDeps: rule.dataDeps || ''
    }

    const explanation = refusal
      ? `按研判规则 ${clue.ruleCode} ${clue.ruleName}（${rule.thresholdExpr || '人工规则'}）判定，线索在 ${clue.startTime} 至 ${clue.endTime} 命中，触发值 ${clue.triggerValue}，阈值 ${clue.thresholdValue}。当前知识库未检索到与该污染物和规则直接对应的法规条款，不能据此生成确定性结论；仍需补充：${gaps.join('；')}。`
      : `按研判规则 ${clue.ruleCode} ${clue.ruleName}（${rule.thresholdExpr || ''}）判定，线索在 ${clue.startTime} 至 ${clue.endTime} 命中，触发值 ${clue.triggerValue}，阈值 ${clue.thresholdValue}。规则依据：${rule.legalBasis || ''}。该结果说明规则条件成立，尚需补齐：${gaps.join('；')}；不能仅凭自动监测数据直接认定违法。`

    const confidence = refusal ? 0.18 : Math.min(0.88, round(0.58 + 0.08 * citations.length, 2))
    const content = {
      summary: `${ent?.name || ''} · ${pt?.pointName || ''} · ${pol?.name || clue.pollutantCode} ${clue.ruleName}`,
      ruleCode: clue.ruleCode,
      ruleName: clue.ruleName,
      timeRange: `${clue.startTime} 至 ${clue.endTime}`,
      triggerValue: clue.triggerValue,
      thresholdValue: clue.thresholdValue,
      ruleAssessment,
      explanation,
      suggestions: refusal
        ? ['补充该污染物对应的排放标准或技术规范条款', '人工核查自动监测设备校准、运维和工况记录', '必要时开展现场采样比对并留存证据']
        : this.suggestions(clue.ruleCode),
      uncertainty: refusal
        ? '证据不足：未检索到可引用条款，建议人工补充依据后再研判。'
        : citations.length < 2
          ? '当前仅检索到少量依据，建议人工补充同行业标准或地方标准后复核。'
          : '结论为规则命中，不等于违法认定；需结合排除条件、原始记录和现场核查确认。',
      evidence: evidenceValues,
      citations,
      refusal,
      jev,
      confidence,
      model: 'mock-rag-v1',
      promptVersion: 'p1.0'
    }

    if (clue.aiStatus !== 'DONE') {
      clue.credibility = Math.max(0, Math.min(100, clue.credibility + (refusal ? -12 : 8)))
    }
    clue.aiStatus = 'DONE'
    clue.credibilityFactors = {
      ...clue.credibilityFactors,
      aiCitationCoverage: refusal ? 0 : 100,
      credibilityAfterAi: clue.credibility,
      ...(jev?.risk?.probability != null ? { jevRiskProbability: jev.risk.probability } : {}),
      ...(jev?.routing ? { jevRouting: jev.routing } : {})
    }
    content.credibility = clue.credibility

    const record = {
      id: this.seq.ai++,
      clueId: clue.id,
      model: 'mock-rag-v1',
      promptVersion: 'p1.0',
      content,
      citations,
      confidence,
      refusal,
      createdAt: fmtDateTimeSec(new Date())
    }
    this.aiAssessments.set(clue.id, record)
    return content
  }

  assessClueSync(clueId) {
    const clue = this.clues.find(c => c.id === Number(clueId))
    if (!clue) throw new Error('线索不存在')
    const historyCases = this.historicalCases(clue)
    const jev = this.buildHeuristicJev(clue, historyCases)
    return this.buildAssessmentContent(clue, jev, historyCases)
  }

  async assessClueAsync(clueId) {
    const clue = this.clues.find(c => c.id === Number(clueId))
    if (!clue) throw new Error('线索不存在')
    const historyCases = this.historicalCases(clue)
    let jev
    if (!this.features.jevAssist) {
      jev = { engine: 'unavailable', calibrated: false, fellBack: true, fallbackReason: 'JEV 辅助判断已在系统设置中关闭' }
    } else {
      try {
        const ent = this.enterprises.find(e => e.id === clue.enterpriseId)
        const pt = this.points.find(p => p.id === clue.pointId)
        const pol = POLLUTANT_MAP[clue.pollutantCode]
        const stateText = `企业：${ent?.name || ''}；监测点：${pt?.pointName || ''}；污染物：${pol?.name || clue.pollutantCode}；规则：${clue.ruleCode} ${clue.ruleName}；触发值 ${clue.triggerValue}，阈值 ${clue.thresholdValue}；证据：${(clue.evidence?.values || []).join('，')}。`
        const outcome = await jevDecide({
          state: stateText,
          engine: process.env.JEV_DECISION_ENGINE || 'auto',
          threshold: this.jevThreshold,
          questions: [
            { id: 'q_risk', type: 'noul', prompt: '规则触发值超过阈值、标准限值，污染物监测点有证据，线索是否存在异常并需要现场核查' },
            {
              id: 'q_action',
              type: 'choice',
              prompt: '推荐处置方式',
              options: [
                { id: 'onsite', label: '转办现场核查' },
                { id: 'evidence', label: '补充材料后再研判' },
                { id: 'invalid', label: '判定数据无效并关闭' }
              ]
            },
            {
              id: 'q_level',
              type: 'score',
              prompt: '风险等级',
              scale: { min: 0, max: 4, step: 1, legend: ['低', '较低', '中等', '较高', '高'] }
            }
          ]
        })
        jev = {
          engine: outcome.engine,
          calibrated: Boolean(outcome.calibrated),
          fellBack: Boolean(outcome.fellBack),
          ...(outcome.fallbackReason ? { fallbackReason: outcome.fallbackReason } : {}),
          latencyMs: outcome.latencyMs || 8,
          threshold: round(this.jevThreshold, 2),
          autoCount: 0,
          reviewCount: 0
        }
        for (const res of outcome.results || []) {
          const routing = this.features.jevAutoRoute ? (res.routing || 'review') : 'review'
          if (routing === 'auto') jev.autoCount++
          else jev.reviewCount++
          if (res.type === 'noul') {
            jev.risk = {
              probability: round(res.noul?.probability ?? 0.5, 3),
              verdict: res.noul?.verdict || 'false',
              confidence: round(res.confidence ?? 0.5, 3),
              routing
            }
          } else if (res.type === 'choice') {
            jev.action = {
              selectedId: res.choice?.selectedId || 'onsite',
              selectedLabel: res.choice?.selectedLabel || '转办现场核查',
              confidence: round(res.confidence ?? 0.5, 3),
              routing,
              probabilities: (res.choice?.probabilities || []).map(p => ({ label: p.label, probability: round(p.probability, 3) }))
            }
          } else if (res.type === 'score') {
            jev.level = {
              value: res.score?.value ?? 2,
              label: res.score?.label || '中等',
              min: res.score?.min ?? 0,
              max: res.score?.max ?? 4,
              confidence: round(res.confidence ?? 0.5, 3),
              routing,
              probabilities: (res.score?.probabilities || []).map(p => ({ value: p.value, label: p.label, probability: round(p.probability, 3) }))
            }
          }
        }
        jev.routing = jev.autoCount > 0 && jev.reviewCount === 0 ? 'auto' : 'review'
        if (!this.features.jevAutoRoute) jev.autoRouteDisabled = true
        if (historyCases.length > 0) jev.historyCases = historyCases
      } catch {
        jev = this.buildHeuristicJev(clue, historyCases)
      }
    }
    const content = this.buildAssessmentContent(clue, jev, historyCases)
    if (clue.eventId) {
      const ev = this.events.find(e => e.id === clue.eventId)
      if (ev) this.rebuildEventsForDate(ev.startTime.slice(0, 10))
    }
    return content
  }

  // ---------------- Risk Calculation ----------------
  rebuildRiskForAll(todayStr = fmtDate(new Date())) {
    const start7 = addDays(todayStr, -7)
    for (const ent of this.enterprises) {
      const recentEvents = this.events.filter(ev => ev.enterpriseId === ent.id && ev.startTime.slice(0, 10) >= start7)
      let high = 0, medium = 0, low = 0
      for (const ev of recentEvents) {
        if (ev.maxSeverity === 'HIGH') high++
        else if (ev.maxSeverity === 'MEDIUM') medium++
        else low++
      }
      const pendingTasks = this.tasks.filter(t => t.enterpriseId === ent.id && t.status !== 'CLOSED').length
      const entTaskNos = new Set(this.tasks.filter(t => t.enterpriseId === ent.id).map(t => t.taskNo))
      const feedbacks = [...this.feedbacks.keys()].filter(no => entTaskNos.has(no)).length

      const entPoints = this.points.filter(p => p.enterpriseId === ent.id)
      const expected = entPoints.reduce((s, p) => s + p.pollutants.length * 24 * 7, 0)
      let actual = 0
      for (const p of entPoints) {
        for (const code of p.pollutants) {
          const map = this.monitoringByKey.get(`${ent.id}|${p.id}|${code}`)
          if (!map) continue
          for (let i = 0; i < 7; i++) {
            actual += (map.get(addDays(todayStr, -i)) || []).length
          }
        }
      }
      const completeness = expected === 0 ? 100 : Math.min(100, Math.round((actual * 100) / expected))
      const rawScore = Math.round(high * 16 + medium * 8 + low * 3 + (100 - completeness) * 0.35 + pendingTasks * 4)
      const score = Math.max(0, Math.min(100, rawScore))
      const level = score < 25 ? 'A' : score < 50 ? 'B' : score < 75 ? 'C' : 'D'
      ent.riskScore = score
      ent.riskLevel = level

      const factors = {
        highEvents: high,
        mediumEvents: medium,
        lowEvents: low,
        dataCompleteness: completeness,
        pendingTasks,
        feedbackCount: feedbacks,
        weightVersion: 'risk-v1'
      }
      const snaps = this.riskSnapshots.get(ent.id) || []
      if (snaps.length === 0) {
        for (let i = 6; i >= 1; i--) {
          const jitter = ((hashInt(`rs|${ent.id}|${i}`) % 13) - 6)
          const s = Math.max(0, Math.min(100, score + jitter))
          snaps.push({
            bizDay: addDays(todayStr, -i),
            score: s,
            level: s < 25 ? 'A' : s < 50 ? 'B' : s < 75 ? 'C' : 'D',
            factors,
            createdAt: `${addDays(todayStr, -i)} 09:00`
          })
        }
      }
      snaps.push({
        bizDay: todayStr,
        score,
        level,
        factors,
        createdAt: fmtDateTime(new Date())
      })
      this.riskSnapshots.set(ent.id, snaps.slice(-14))
    }
    for (const ev of this.events) {
      const ent = this.enterprises.find(e => e.id === ev.enterpriseId)
      if (ent) ev.riskScore = ent.riskScore
    }
  }

  // ---------------- Backtest ----------------
  evaluateBacktest(startDate, endDate) {
    const labelMap = new Map()
    for (const l of this.labels) {
      if (l.bizDate < startDate || l.bizDate > endDate) continue
      const k = `${l.ruleCode}|${l.pointId}|${l.pollutantCode}|${l.bizDate}`
      labelMap.set(k, (labelMap.get(k) || 0) + 1)
    }
    const detectedMap = new Map()
    for (const c of this.clues) {
      const d = c.startTime.slice(0, 10)
      if (d < startDate || d > endDate || !c.ruleCode.startsWith('R')) continue
      const k = `${c.ruleCode}|${c.pointId}|${c.pollutantCode}|${d}`
      detectedMap.set(k, (detectedMap.get(k) || 0) + 1)
    }
    const ruleNames = Object.fromEntries(this.rules.map(r => [r.ruleCode, r.name]))
    const keys = new Set([...labelMap.keys(), ...detectedMap.keys()])
    const stats = new Map()
    for (const key of keys) {
      const ruleCode = key.split('|')[0]
      const lc = labelMap.get(key) || 0
      const dc = detectedMap.get(key) || 0
      const tp = Math.min(lc, dc)
      const fp = Math.max(0, dc - lc)
      const fn = Math.max(0, lc - dc)
      const s = stats.get(ruleCode) || [0, 0, 0, 0, 0]
      s[0] += tp; s[1] += fp; s[2] += fn; s[3] += lc; s[4] += dc
      stats.set(ruleCode, s)
    }
    const ratio = (a, b) => (b === 0 ? 0 : a / b)
    const f1 = (tp, fp, fn) => {
      const p = ratio(tp, tp + fp)
      const r = ratio(tp, tp + fn)
      return p + r === 0 ? 0 : (2 * p * r) / (p + r)
    }
    const total = [0, 0, 0, 0, 0]
    const byRule = [...stats.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ruleCode, s]) => {
        for (let i = 0; i < 5; i++) total[i] += s[i]
        return {
          ruleCode,
          ruleName: ruleNames[ruleCode] || ruleCode,
          labels: s[3],
          detected: s[4],
          tp: s[0],
          fp: s[1],
          fn: s[2],
          precision: round(ratio(s[0], s[0] + s[1]), 4),
          recall: round(ratio(s[0], s[0] + s[2]), 4),
          f1: round(f1(s[0], s[1], s[2]), 4)
        }
      })
    const overall = {
      labels: total[3],
      detected: total[4],
      tp: total[0],
      fp: total[1],
      fn: total[2],
      precision: round(ratio(total[0], total[0] + total[1]), 4),
      recall: round(ratio(total[0], total[0] + total[2]), 4),
      f1: round(f1(total[0], total[1], total[2]), 4)
    }
    return {
      startDate,
      endDate,
      overall,
      byRule,
      matchMethod: '按规则+点位+污染物+日期分组计数匹配，TP=min(标签数,命中数)',
      note: '这是原型回测口径，时间边界和状态排除的细粒度匹配可在后续版本加强。'
    }
  }

  runBacktest(startDate, endDate, operator) {
    const metrics = this.evaluateBacktest(startDate, endDate)
    const id = this.seq.backtest++
    const runNo = `BT${fmtDate(new Date()).replace(/-/g, '')}${String(id).padStart(4, '0')}`
    const run = {
      id,
      runNo,
      startDate,
      endDate,
      ruleVersion: 'R001-R009/v2.0',
      totalLabels: metrics.overall.labels,
      detectedCount: metrics.overall.detected,
      truePositive: metrics.overall.tp,
      falsePositive: metrics.overall.fp,
      falseNegative: metrics.overall.fn,
      precision: metrics.overall.precision,
      recall: metrics.overall.recall,
      f1: metrics.overall.f1,
      createdBy: operator,
      createdAt: fmtDateTime(new Date()),
      metrics
    }
    this.backtests.unshift(run)
    return { ...metrics, id, runNo, createdBy: operator }
  }

  // ---------------- Reports ----------------
  seedReports() {
    const candidates = this.events.filter(e => e.status === 'CLOSED' || e.status === 'FEEDBACK').slice(0, 12)
    for (const ev of candidates) {
      this.generateReport(ev.id, '周审核')
    }
  }

  generateReport(eventId, operator) {
    const detail = this.getEventDetail(eventId)
    if (!detail) throw new Error('事件不存在')
    const { event, clues, tasks } = detail
    const id = this.seq.report++
    const reportNo = `RP${fmtDate(new Date()).replace(/-/g, '')}${String(id).padStart(4, '0')}`
    const title = `固定污染源异常线索核查报告 · ${event.title}`

    const row = (label, val) => `<tr><th>${escHtml(label)}</th><td>${escHtml(val ?? '—')}</td></tr>`
    const statusLabel = s => ({
      PENDING_DISPATCH: '待下发', DISPATCHED: '已下发', IN_PROGRESS: '执行中',
      FEEDBACK: '已反馈', CLOSED: '已关闭', DISPATCH_FAILED: '下发失败'
    }[s] || s)

    const suggestions = []
    let html = `<div class="report-doc">`
    html += `<div class="report-head"><div><div class="report-label">FIXED SOURCE INTELLIGENCE</div><h1>固定污染源异常线索核查报告</h1><p>报告编号 ${escHtml(reportNo)} · 生成时间 ${fmtDateTime(new Date())}</p></div><div class="report-status">辅助生成<br/><b>需人工审核</b></div></div>`
    html += `<h2>一、企业基本情况</h2><table class="kv">${row('企业名称', event.enterpriseName)}${row('行业 / 区域', `${event.industry} / ${event.region}`)}${row('风险等级', event.riskLevel)}${row('监测点位', event.pointName)}${row('污染物', `${event.pollutantName}（${event.unit}）`)}${row('适用标准', event.standardRef)}</table>`
    html += `<h2>二、异常事件</h2><table class="kv">${row('事件编号', event.eventNo)}${row('事件标题', event.title)}${row('发生时间', `${event.startTime} 至 ${event.endTime}`)}${row('优先级 / 严重度', `${event.priority} / ${event.maxSeverity}`)}${row('可信度', event.credibility)}${row('关联线索', `${event.clueCount} 条`)}</table>`
    html += `<h2>三、证据链</h2>`
    for (const c of clues) {
      html += `<div class="clue"><div class="clue-title">${escHtml(c.ruleCode)} ${escHtml(c.ruleName)} <span>${escHtml(c.startTime)} 至 ${escHtml(c.endTime)}</span></div><p>触发值 <b>${escHtml(c.triggerValue)}</b>，阈值 <b>${escHtml(c.thresholdValue)}</b>，可信度 <b>${escHtml(c.credibility)}</b></p>`
      if (c.evidence?.values?.length) {
        html += `<ul>${c.evidence.values.map(v => `<li>${escHtml(v)}</li>`).join('')}</ul>`
      }
      html += `</div>`
    }
    html += `<h2>四、AI 辅助研判与引用依据</h2>`
    for (const c of clues) {
      if (!c.ai) {
        html += `<div class="clue"><div class="clue-title">${escHtml(c.ruleName)}</div><p class="muted">尚未生成 AI 研判。</p></div>`
        continue
      }
      const content = c.ai.content || {}
      html += `<div class="ai-block"><div class="clue-title">${escHtml(c.ruleName)} · AI 研判</div>`
      html += c.ai.refusal
        ? `<p class="refusal">未检索到可引用条款，AI 已拒答，需人工补充依据。</p>`
        : `<p>${escHtml(content.explanation)}</p>`
      if (c.ai.citations?.length) {
        html += `<div class="citations">${c.ai.citations.map(ci => `<div class="citation"><b>${escHtml(ci.law)} ${escHtml(ci.clause)}</b><span>${escHtml(ci.title)} · 生效 ${escHtml(ci.effectiveDate)}</span><p>${escHtml(ci.quote)}</p></div>`).join('')}</div>`
      }
      for (const s of content.suggestions || []) suggestions.push({ ruleName: c.ruleName, suggestion: s })
      html += `</div>`
    }
    html += `<h2>五、建议核查内容</h2><ul class="suggestions">${suggestions.length ? suggestions.map(s => `<li>[${escHtml(s.ruleName)}] ${escHtml(s.suggestion)}</li>`).join('') : '<li>结合现场工况和监测设备运维记录进一步核查。</li>'}</ul>`
    html += `<h2>六、核查任务与现场反馈</h2>`
    if (!tasks.length) {
      html += `<p class="muted">尚未创建核查任务。</p>`
    } else {
      for (const t of tasks) {
        const fb = this.feedbacks.get(t.taskNo)
        html += `<div class="task"><div class="clue-title">${escHtml(t.taskNo)} · ${escHtml(statusLabel(t.status))}</div>`
        if (!fb) {
          html += `<p class="muted">暂未提交现场反馈。</p>`
        } else {
          html += `<p>核查人员：${escHtml(fb.inspector)} · 提交时间：${escHtml(fb.submittedAt)}</p><p>发现问题：${escHtml(fb.problem)}</p><p>处置情况：${escHtml(fb.disposal)}</p>`
          if (fb.watermark) html += `<p class="watermark">取证水印：${escHtml(fb.watermark)}</p>`
        }
        html += `</div>`
      }
    }
    html += `<p class="disclaimer">本报告由系统根据模拟监测数据、规则证据、公开法规片段和 AI 辅助研判生成，报告内容需由工作人员复核，不替代现场核查和行政执法决定。</p></div>`

    const report = {
      id,
      reportNo,
      eventId: event.id,
      eventNo: event.eventNo,
      enterpriseName: event.enterpriseName,
      title,
      contentHtml: html,
      status: 'DRAFT',
      createdBy: operator,
      createdAt: fmtDateTime(new Date())
    }
    this.reports.unshift(report)
    return report
  }

  // ---------------- Data Hub ----------------
  seedDataHub(today) {
    this.catalogs = [
      { id: 1, code: 'ENTERPRISE_MASTER', name: '企业基础信息', category: '基础数据', sensitivity: 'CONTROLLED', sourceApi: '/api/data-service/v1/export/ENTERPRISE_MASTER', description: '企业主体、生产状态、排污许可、地址、联络信息与地图坐标', enabled: true },
      { id: 2, code: 'MONITOR_POINT_MASTER', name: '排口与监测点', category: '基础数据', sensitivity: 'CONTROLLED', sourceApi: '/api/data-service/v1/export/MONITOR_POINT_MASTER', description: '企业排口、监测点类型、运行状态与关联污染物', enabled: true },
      { id: 3, code: 'POLLUTANT_STANDARD', name: '污染物与排放限值', category: '标准数据', sensitivity: 'PUBLIC', sourceApi: '/api/data-service/v1/export/POLLUTANT_STANDARD', description: '污染物编码、计量单位、排放限值与标准依据', enabled: true },
      { id: 4, code: 'MONITORING_HOURLY', name: '小时监测明细', category: '监测数据', sensitivity: 'CONTROLLED', sourceApi: '/api/data-service/v1/export/MONITORING_HOURLY', description: '排口/监测点小时实测值、折算值、流量与数据状态', enabled: true },
      { id: 5, code: 'MONITORING_DAILY', name: '日监测指标', category: '监测数据', sensitivity: 'CONTROLLED', sourceApi: '/api/data-service/v1/export/MONITORING_DAILY', description: '按企业、点位、污染物聚合的日样本数、最小/最大/均值与异常数', enabled: true },
      { id: 6, code: 'KEY_DISCHARGE_UNIT', name: '重点排污单位公开名录', category: '公开数据', sensitivity: 'PUBLIC', sourceApi: '/api/data-service/v1/export/KEY_DISCHARGE_UNIT', description: '来源：北京市生态环境局、朝阳区生态环境局历年公开名录；含企业名称、区域、信用代码和名录类别', enabled: true },
      { id: 7, code: 'STANDARD_LIBRARY', name: '公开标准与依据', category: '公开数据', sensitivity: 'PUBLIC', sourceApi: '/api/data-service/v1/export/STANDARD_LIBRARY', description: '来源：国家标准全文公开系统、生态环境部；含标准号、发布/实施日期、适用范围和数据平台入口', enabled: true }
    ]

    this.subscribers = [
      { id: this.seq.subscriber++, code: 'NPE', name: '国家排污许可信息平台', systemType: '国家级', endpoint: '/mock-consumer/v1/npe/ingest', appKey: 'npe-open-key', appSecret: 'npe-demo-secret-2026', datasets: 'ENTERPRISE_MASTER,MONITOR_POINT_MASTER,MONITORING_DAILY,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY', enabled: true, lastDispatchAt: null },
      { id: this.seq.subscriber++, code: 'ENF', name: '北京市生态环境执法平台', systemType: '省级', endpoint: '/mock-consumer/v1/enf/ingest', appKey: 'enf-open-key', appSecret: 'enf-demo-secret-2026', datasets: 'ENTERPRISE_MASTER,MONITOR_POINT_MASTER,MONITORING_HOURLY,POLLUTANT_STANDARD,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY', enabled: true, lastDispatchAt: null },
      { id: this.seq.subscriber++, code: 'CITY', name: '城市运行管理平台', systemType: '市级', endpoint: '/mock-consumer/v1/city/ingest', appKey: 'city-open-key', appSecret: 'city-demo-secret-2026', datasets: 'MONITORING_HOURLY,MONITORING_DAILY,POLLUTANT_STANDARD,STANDARD_LIBRARY', enabled: true, lastDispatchAt: null },
      { id: this.seq.subscriber++, code: 'OPEN', name: '国家公共数据开放平台', systemType: '国家级', endpoint: '/mock-consumer/v1/open/ingest', appKey: 'open-open-key', appSecret: 'open-demo-secret-2026', datasets: 'ENTERPRISE_MASTER,MONITOR_POINT_MASTER,POLLUTANT_STANDARD,MONITORING_DAILY,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY', enabled: true, lastDispatchAt: null },
      { id: this.seq.subscriber++, code: 'EDGE', name: '海淀区生态环境分局边缘节点', systemType: '区级', endpoint: '/mock-consumer/v1/edge/ingest', appKey: 'edge-open-key', appSecret: 'edge-demo-secret-2026', datasets: 'MONITORING_HOURLY,MONITORING_DAILY', enabled: false, lastDispatchAt: null }
    ]

    for (const cat of this.catalogs) {
      this.publishDataPackage(cat.code, today, '国家数据仓服务')
    }
  }

  exportDataset(datasetCode, bizDate = fmtDate(new Date())) {
    const code = String(datasetCode || '').trim().toUpperCase()
    let records = []
    if (code === 'ENTERPRISE_MASTER') {
      records = this.enterprises.map(e => ({
        id: e.id, name: e.name, industry: e.industry, region: e.region,
        managementLevel: e.managementLevel, creditCode: e.creditCode,
        productionStatus: e.productionStatus, permitNo: e.permitNo,
        address: e.address, longitude: e.longitude, latitude: e.latitude
      }))
    } else if (code === 'MONITOR_POINT_MASTER') {
      records = this.points.map(p => ({
        id: p.id, enterpriseId: p.enterpriseId, outletName: p.outletName,
        pointName: p.pointName, pointType: p.pointType, status: p.status, pollutants: p.pollutants
      }))
    } else if (code === 'POLLUTANT_STANDARD') {
      records = POLLUTANTS.map(p => ({
        code: p.code, name: p.name, unit: p.unit, limitValue: p.limitValue, standardRef: p.standardRef
      }))
    } else if (code === 'MONITORING_HOURLY') {
      for (const map of this.monitoringByKey.values()) {
        const arr = map.get(bizDate)
        if (arr) {
          for (const r of arr) {
            records.push({
              enterpriseId: r.enterpriseId, pointId: r.pointId, pollutantCode: r.pollutantCode,
              monitorTime: r.time, measuredValue: r.measuredValue, convertedValue: r.convertedValue,
              flowValue: r.flowValue, dataStatus: r.dataStatus
            })
            if (records.length >= 240) break
          }
        }
        if (records.length >= 240) break
      }
    } else if (code === 'MONITORING_DAILY') {
      for (const [k, map] of this.monitoringByKey.entries()) {
        const [enterpriseId, pointId, pollutantCode] = k.split('|')
        const arr = map.get(bizDate) || []
        if (!arr.length) continue
        const vals = arr.map(x => x.measuredValue)
        const sum = vals.reduce((a, b) => a + b, 0)
        records.push({
          bizDate, enterpriseId, pointId, pollutantCode,
          sampleCount: arr.length,
          avgValue: round(sum / arr.length),
          maxValue: Math.max(...vals),
          minValue: Math.min(...vals),
          abnormalCount: arr.filter(x => x.dataStatus !== 'NORMAL').length
        })
      }
    } else if (code === 'KEY_DISCHARGE_UNIT') {
      records = PUBLIC_KEY_UNITS
    } else if (code === 'STANDARD_LIBRARY') {
      records = PUBLIC_STANDARDS
    }
    return {
      datasetCode: code,
      bizDate,
      exportedAt: fmtDateTimeSec(new Date()),
      recordCount: records.length,
      records
    }
  }

  publishDataPackage(datasetCode, bizDate, operator) {
    const code = String(datasetCode || '').trim().toUpperCase()
    const catalog = this.catalogs.find(c => c.code === code)
    if (!catalog) throw new Error('数据目录不存在')
    const resolvedDate = bizDate || fmtDate(new Date())
    const body = this.exportDataset(code, resolvedDate)
    const id = this.seq.pkg++
    const packageNo = `DP${resolvedDate.replace(/-/g, '')}${String(id).padStart(4, '0')}`
    const bodyJson = JSON.stringify(body)
    const payloadHash = sha256(bodyJson)
    const envelope = {
      header: {
        packageNo,
        datasetCode: code,
        datasetName: catalog.name,
        dataOwner: '净源智研固定污染源企业画像与研判平台',
        generatedAt: fmtDateTimeSec(new Date()),
        recordCount: body.recordCount,
        sensitivity: catalog.sensitivity,
        schemaVersion: '1.0',
        hash: payloadHash
      },
      body
    }
    const payloadJson = JSON.stringify(envelope, null, 2)
    const pkg = {
      id,
      packageNo,
      datasetCode: code,
      datasetName: catalog.name,
      bizDate: resolvedDate,
      recordCount: body.recordCount,
      payloadJson,
      payloadHash,
      status: 'PUBLISHED',
      createdBy: operator,
      createdAt: fmtDateTime(new Date())
    }
    this.packages.unshift(pkg)

    const targets = this.subscribers.filter(s =>
      s.enabled && s.datasets.split(',').map(x => x.trim().toUpperCase()).includes(code)
    )
    for (const sub of targets) {
      this.dispatchPackageToSubscriber(pkg, sub, null)
    }
    this.refreshDataPackageStatus(pkg.id)
    this.audit(operator, 'PUBLISH_DATA', 'DATA_HUB', packageNo, `发布数据包 ${code}，记录 ${body.recordCount} 条，订阅方 ${targets.length} 个`)
    return this.getDataPackageDetail(pkg.id)
  }

  dispatchPackageToSubscriber(pkg, sub, existingDispatchId) {
    const ts = String(Date.now())
    const sig = hmacSha256(sub.appSecret || '', `${ts}\n${pkg.packageNo}\n${sha256(pkg.payloadJson)}`)
    const nowSec = fmtDateTimeSec(new Date())
    const latencyMs = 12 + (hashInt(`${pkg.packageNo}|${sub.code}`) % 35)
    const receiptNo = `RC${fmtDate(new Date()).replace(/-/g, '')}${String(this.seq.receipt++).padStart(4, '0')}`
    const existingReceipt = this.dataReceipts.find(r => r.packageNo === pkg.packageNo && r.subscriberCode === sub.code)
    if (!existingReceipt) {
      this.dataReceipts.push({
        receiptNo,
        packageNo: pkg.packageNo,
        subscriberCode: sub.code,
        datasetCode: pkg.datasetCode,
        recordCount: pkg.recordCount,
        receivedAt: fmtDateTime(new Date()),
        status: 'ACCEPTED'
      })
    }
    const responseBody = JSON.stringify({
      accepted: true,
      receiptNo: existingReceipt?.receiptNo || receiptNo,
      message: '数据包接收成功',
      packageNo: pkg.packageNo,
      subscriberCode: sub.code,
      validation: 'HMAC-SHA256'
    })
    sub.lastDispatchAt = fmtDateTime(new Date())

    if (existingDispatchId) {
      const d = this.dataDispatches.find(x => x.id === existingDispatchId)
      if (d) {
        d.status = 'SENT'
        d.httpStatus = 200
        d.latencyMs = latencyMs
        d.retryCount += 1
        d.signature = sig
        d.responseBody = responseBody
        d.errorMessage = null
        d.sentAt = nowSec
      }
      return d
    }

    const dId = this.seq.dispatch++
    const dispatch = {
      id: dId,
      dispatchNo: `DS${fmtDate(new Date()).replace(/-/g, '')}${String(dId).padStart(4, '0')}`,
      packageId: pkg.id,
      packageNo: pkg.packageNo,
      subscriberId: sub.id,
      subscriberCode: sub.code,
      subscriberName: sub.name,
      datasetCode: pkg.datasetCode,
      endpoint: sub.endpoint,
      status: 'SENT',
      httpStatus: 200,
      latencyMs,
      retryCount: 0,
      payloadHash: pkg.payloadHash,
      signature: sig,
      responseBody,
      errorMessage: null,
      sentAt: nowSec
    }
    this.dataDispatches.unshift(dispatch)
    return dispatch
  }

  refreshDataPackageStatus(pkgId) {
    const pkg = this.packages.find(p => p.id === pkgId)
    if (!pkg) return
    const list = this.dataDispatches.filter(d => d.packageId === pkgId)
    if (!list.length) pkg.status = 'PUBLISHED'
    else if (list.every(d => d.status === 'SENT')) pkg.status = 'DISTRIBUTED'
    else if (list.every(d => d.status === 'FAILED')) pkg.status = 'FAILED'
    else pkg.status = 'PARTIAL'
  }

  getDataPackageDetail(id) {
    const pkg = this.packages.find(p => p.id === Number(id))
    if (!pkg) return null
    const dispatches = this.dataDispatches
      .filter(d => d.packageId === pkg.id)
      .map(d => {
        const rec = this.dataReceipts.find(r => r.packageNo === d.packageNo && r.subscriberCode === d.subscriberCode)
        return {
          id: d.id,
          dispatchNo: d.dispatchNo,
          subscriberCode: d.subscriberCode,
          subscriberName: d.subscriberName,
          datasetCode: d.datasetCode,
          status: d.status,
          httpStatus: d.httpStatus,
          latencyMs: d.latencyMs,
          retryCount: d.retryCount,
          errorMessage: d.errorMessage,
          sentAt: d.sentAt,
          receiptNo: rec?.receiptNo || null
        }
      })
    return {
      id: pkg.id,
      packageNo: pkg.packageNo,
      datasetCode: pkg.datasetCode,
      datasetName: pkg.datasetName,
      bizDate: pkg.bizDate,
      recordCount: pkg.recordCount,
      payloadHash: pkg.payloadHash,
      status: pkg.status,
      createdBy: pkg.createdBy,
      createdAt: pkg.createdAt,
      payloadPreview: pkg.payloadJson.length <= 6000 ? pkg.payloadJson : pkg.payloadJson.slice(0, 6000) + '\n…',
      payloadSize: Buffer.byteLength(pkg.payloadJson, 'utf8'),
      dispatches
    }
  }

  // ---------------- Query Helpers ----------------
  listEvents({ status, priority, enterpriseId, keyword } = {}) {
    const entMap = Object.fromEntries(this.enterprises.map(e => [e.id, e]))
    const ptMap = Object.fromEntries(this.points.map(p => [p.id, p]))
    const prioRank = { P1: 1, P2: 2, P3: 3 }
    return this.events
      .filter(ev => {
        if (status && ev.status !== status) return false
        if (priority && ev.priority !== priority) return false
        if (enterpriseId && ev.enterpriseId !== enterpriseId) return false
        if (keyword) {
          const ent = entMap[ev.enterpriseId]
          const kw = keyword.toLowerCase()
          if (!ev.title.toLowerCase().includes(kw) && !(ent?.name || '').toLowerCase().includes(kw)) return false
        }
        return true
      })
      .sort((a, b) => (prioRank[a.priority] - prioRank[b.priority]) || b.startTime.localeCompare(a.startTime))
      .slice(0, 200)
      .map(ev => {
        const ent = entMap[ev.enterpriseId]
        const pt = ptMap[ev.pointId]
        const pol = POLLUTANT_MAP[ev.pollutantCode]
        return {
          ...ev,
          enterpriseName: ent?.name || ev.enterpriseId,
          region: ent?.region || '',
          pointName: pt?.pointName || ev.pointId,
          pollutantName: pol?.name || ev.pollutantCode
        }
      })
  }

  getEventDetail(id) {
    const ev = this.events.find(e => e.id === Number(id))
    if (!ev) return null
    const ent = this.enterprises.find(e => e.id === ev.enterpriseId)
    const pt = this.points.find(p => p.id === ev.pointId)
    const pol = POLLUTANT_MAP[ev.pollutantCode]
    const event = {
      ...ev,
      enterpriseName: ent?.name || '',
      industry: ent?.industry || '',
      region: ent?.region || '',
      riskLevel: ent?.riskLevel || 'A',
      pointName: pt?.pointName || '',
      outletName: pt?.outletName || '',
      pollutantName: pol?.name || ev.pollutantCode,
      unit: pol?.unit || '',
      limitValue: pol?.limitValue || 0,
      standardRef: pol?.standardRef || ''
    }
    const clues = this.clues
      .filter(c => c.eventId === ev.id)
      .sort((a, b) => this.severityWeight(b.severity) - this.severityWeight(a.severity) || a.startTime.localeCompare(b.startTime))
      .map(c => {
        const ai = this.aiAssessments.get(c.id)
        return {
          id: c.id,
          clueNo: c.clueNo,
          ruleCode: c.ruleCode,
          ruleName: c.ruleName,
          severity: c.severity,
          status: c.status,
          triggerValue: c.triggerValue,
          thresholdValue: c.thresholdValue,
          credibility: c.credibility,
          aiStatus: c.aiStatus,
          startTime: c.startTime,
          endTime: c.endTime,
          evidence: c.evidence,
          ...(ai ? { ai } : {})
        }
      })
    const tasks = this.tasks
      .filter(t => t.eventId === ev.id)
      .sort((a, b) => b.id - a.id)
      .map(t => ({
        id: t.id, taskNo: t.taskNo, clueId: t.clueId, status: t.status,
        assignee: t.assignee, externalNo: t.externalNo, createdAt: t.createdAt,
        dueAt: t.dueAt, dispatchedAt: t.dispatchedAt, feedbackAt: t.feedbackAt
      }))
    return { event, clues, tasks }
  }

  getTaskDetail(task) {
    if (!task) return null
    const ent = this.enterprises.find(e => e.id === task.enterpriseId)
    const clue = this.clues.find(c => c.id === task.clueId)
    const pt = clue ? this.points.find(p => p.id === clue.pointId) : null
    const pol = clue ? POLLUTANT_MAP[clue.pollutantCode] : null
    const ai = clue ? this.aiAssessments.get(clue.id) : null
    const nowTs = Date.now()
    return {
      ...task,
      enterpriseName: ent?.name || '',
      region: ent?.region || '',
      slaStatus: task.status !== 'CLOSED' && task.dueTs < nowTs ? 'OVERDUE' : 'NORMAL',
      feedback: this.feedbacks.get(task.taskNo) || null,
      clue: clue ? {
        id: clue.id,
        clueNo: clue.clueNo,
        ruleCode: clue.ruleCode,
        ruleName: clue.ruleName,
        severity: clue.severity,
        triggerValue: clue.triggerValue,
        thresholdValue: clue.thresholdValue,
        evidence: clue.evidence,
        aiStatus: clue.aiStatus,
        credibility: clue.credibility,
        startTime: clue.startTime,
        endTime: clue.endTime,
        pointName: pt?.pointName || '',
        pollutantName: pol?.name || clue.pollutantCode,
        ...(ai ? { aiContent: ai.content, aiCitations: ai.citations } : {})
      } : null
    }
  }

  // ---------------- Real-time Anomaly Simulator ----------------
  getSimulatorPresets() {
    return [
      {
        id: 'exceed-burst',
        name: '连续超标排放（R001）',
        desc: '连续 4 小时实测浓度达国标限值 1.6 倍，验证高危超标事件聚合与风险飙升',
        anomalyType: 'EXCEED',
        enterpriseId: 'E001',
        pointId: 'P001-1',
        pollutantCode: 'NOX',
        startHour: 9,
        durationHours: 4,
        multiplier: 1.6,
        severity: 'HIGH'
      },
      {
        id: 'post-exceed-drop',
        name: '超标后疑似稀释骤降（R001+R007）',
        desc: '连续 3 小时超标后下一小时浓度突降 65%，触发超标与异常骤降双线索联动',
        anomalyType: 'POST_EXCEED_DROP',
        enterpriseId: 'E002',
        pointId: 'P002-1',
        pollutantCode: 'SO2',
        startHour: 13,
        durationHours: 3,
        multiplier: 1.45,
        severity: 'HIGH'
      },
      {
        id: 'constant-freeze',
        name: '仪表读数恒值卡死（R003）',
        desc: '连续 6 小时读数完全锁定为固定数值，排查传感器故障或人为固定输出',
        anomalyType: 'CONSTANT',
        enterpriseId: 'E003',
        pointId: 'P003-1',
        pollutantCode: 'PM',
        startHour: 8,
        durationHours: 6,
        multiplier: 0.72,
        severity: 'MEDIUM'
      },
      {
        id: 'status-conflict',
        name: '标记停运但实测非零（R005）',
        desc: '数据状态标记为 STOPPED（停运），但排放浓度持续维持高负荷运行水平',
        anomalyType: 'STATUS',
        enterpriseId: 'E004',
        pointId: 'P004-1',
        pollutantCode: 'COD',
        startHour: 10,
        durationHours: 4,
        multiplier: 0.85,
        severity: 'HIGH'
      },
      {
        id: 'missing-gap',
        name: '排口传输断流缺失（R002）',
        desc: '连续 6 小时监测报文缺失且无检修报备，同步触发数据质量 ERROR 与线索',
        anomalyType: 'MISSING',
        enterpriseId: 'E005',
        pointId: 'P005-1',
        pollutantCode: 'VOC',
        startHour: 11,
        durationHours: 6,
        multiplier: 0,
        severity: 'MEDIUM'
      },
      {
        id: 'edge-hugging',
        name: '长期压线贴限值运行（R009）',
        desc: '连续 8 小时贴近排放限值 94% 极低波动运行，排查参数人为卡边控制',
        anomalyType: 'EDGE',
        enterpriseId: 'E006',
        pointId: 'P006-1',
        pollutantCode: 'NH3N',
        startHour: 6,
        durationHours: 8,
        multiplier: 0.94,
        severity: 'LOW'
      }
    ]
  }

  async injectSimulation(params = {}, operator = '系统管理员') {
    const today = fmtDate(new Date())
    const bizDate = params.bizDate && /^\d{4}-\d{2}-\d{2}$/.test(params.bizDate) ? params.bizDate : today
    const ent = this.enterprises.find(e => e.id === params.enterpriseId) || this.enterprises[0]
    const entPoints = this.points.filter(p => p.enterpriseId === ent.id)
    const pt = entPoints.find(p => p.id === params.pointId) || entPoints[0]
    if (!ent || !pt) throw new Error('企业或监测点位不存在')
    const pollutantCode = (pt.pollutants || []).includes(params.pollutantCode)
      ? params.pollutantCode
      : (pt.pollutants?.[0] || 'SO2')
    const pol = POLLUTANT_MAP[pollutantCode] || POLLUTANTS[0]
    const anomalyType = String(params.anomalyType || 'EXCEED').toUpperCase()
    const startHour = Math.max(0, Math.min(22, Number(params.startHour ?? 9)))
    const duration = Math.max(1, Math.min(24 - startHour, Number(params.durationHours ?? 4)))
    const endHour = Math.min(23, startHour + duration - 1)
    const multiplier = Math.max(0, Math.min(4, Number(params.multiplier ?? 1.5)))
    const runAi = params.runAi !== false

    const key = `${ent.id}|${pt.id}|${pollutantCode}`
    let byDate = this.monitoringByKey.get(key)
    if (!byDate) {
      byDate = new Map()
      this.monitoringByKey.set(key, byDate)
    }
    const existingRows = [...(byDate.get(bizDate) || [])].sort((a, b) => a.hour - b.hour)
    const existingMap = new Map(existingRows.map(r => [r.hour, r]))

    const beforeRisk = { score: ent.riskScore, level: ent.riskLevel }
    const beforeSeries = []
    for (let h = 0; h < 24; h++) {
      const r = existingMap.get(h)
      beforeSeries.push({
        hour: h,
        time: `${bizDate} ${pad2(h)}:00`,
        value: r ? r.measuredValue : null,
        status: r ? r.dataStatus : 'MISSING'
      })
    }

    // Build mutated 24-hour series
    const targetVal = round(pol.limitValue * (multiplier || 1.45), 2)
    const nextRows = []
    const batchNo = `SIM-${bizDate.replace(/-/g, '')}-${Date.now().toString().slice(-4)}`
    for (let h = 0; h < 24; h++) {
      const base = existingMap.get(h) || {
        enterpriseId: ent.id,
        pointId: pt.id,
        pollutantCode,
        bizDate,
        hour: h,
        monitorTime: `${bizDate}T${pad2(h)}:00:00`,
        time: `${bizDate} ${pad2(h)}:00`,
        measuredValue: round(pol.limitValue * 0.52),
        convertedValue: round(pol.limitValue * 0.55),
        flowValue: pt.pointType === '废水' ? 145 : 3600,
        dataStatus: 'NORMAL',
        batchNo
      }
      const inRange = h >= startHour && h <= endHour
      if (inRange && anomalyType === 'MISSING') {
        continue
      }
      const row = { ...base, batchNo }
      if (inRange) {
        if (anomalyType === 'EXCEED' || anomalyType === 'POST_EXCEED_DROP') {
          row.measuredValue = round(targetVal * (0.96 + ((h % 3) * 0.04)), 2)
          row.convertedValue = round(row.measuredValue * 1.05, 2)
          row.dataStatus = 'NORMAL'
        } else if (anomalyType === 'CONSTANT') {
          row.measuredValue = round(pol.limitValue * (multiplier || 0.72), 2)
          row.convertedValue = round(row.measuredValue * 1.05, 2)
          row.dataStatus = 'NORMAL'
        } else if (anomalyType === 'STATUS') {
          row.measuredValue = round(pol.limitValue * (multiplier || 0.85), 2)
          row.convertedValue = round(row.measuredValue * 1.05, 2)
          row.dataStatus = 'STOPPED'
        } else if (anomalyType === 'ZERO') {
          row.measuredValue = 0
          row.convertedValue = 0
          row.dataStatus = 'NORMAL'
        } else if (anomalyType === 'EDGE') {
          row.measuredValue = round(pol.limitValue * Math.max(0.9, Math.min(0.98, multiplier || 0.94)), 2)
          row.convertedValue = round(row.measuredValue * 1.05, 2)
          row.dataStatus = 'NORMAL'
        } else if (anomalyType === 'JUMP' && h === startHour) {
          row.measuredValue = round(pol.limitValue * Math.max(1.3, multiplier || 1.8), 2)
          row.convertedValue = round(row.measuredValue * 1.05, 2)
        }
      } else if (anomalyType === 'POST_EXCEED_DROP' && h === endHour + 1) {
        row.measuredValue = round(pol.limitValue * 0.28, 2)
        row.convertedValue = round(row.measuredValue * 1.05, 2)
      }
      nextRows.push(row)
    }

    byDate.set(bizDate, nextRows)
    this.customMonitoringOverrides[`${key}|${bizDate}`] = nextRows
    if (anomalyType === 'MISSING') {
      this.recordQualityForDate(batchNo, bizDate)
    }

    // Create simulated clues cleanly
    const ruleMap = Object.fromEntries(this.rules.map(r => [r.ruleCode, r]))
    const createdClues = []
    const makeClue = (ruleCode, sH, eH, trigVal, threshVal, sev, vals) => {
      const rMeta = ruleMap[ruleCode] || { name: ruleCode, confidenceBase: 82 }
      const id = this.seq.clue++
      const clue = {
        id,
        clueNo: `CLSIM${bizDate.replace(/-/g, '')}${String(id).padStart(4, '0')}`,
        enterpriseId: ent.id,
        pointId: pt.id,
        pollutantCode,
        ruleCode,
        ruleName: rMeta.name || ruleCode,
        severity: sev,
        startTime: `${bizDate} ${pad2(sH)}:00`,
        endTime: `${bizDate} ${pad2(eH)}:59`,
        triggerValue: round(trigVal, 2),
        thresholdValue: round(threshVal, 2),
        evidence: {
          ruleCode,
          ruleName: rMeta.name || ruleCode,
          summary: `[仿真注入] ${pt.pointName} ${pol.name} ${rMeta.name}（${pad2(sH)}:00-${pad2(eH)}:59）`,
          values: vals
        },
        fingerprint: `SIM|${ruleCode}|${pt.id}|${pollutantCode}|${bizDate}|${id}`,
        status: 'PENDING',
        source: 'SIMULATOR',
        credibility: Math.min(96, (rMeta.confidenceBase || 82) + 4),
        credibilityFactors: { ruleBase: rMeta.confidenceBase || 82, dataCompleteness: Math.round((nextRows.length / 24) * 100), durationHours: eH - sH + 1, source: 'SIMULATOR' },
        aiStatus: 'NONE',
        eventId: null,
        batchNo,
        createdAt: fmtDateTimeSec(new Date())
      }
      this.clues.push(clue)
      createdClues.push(clue)
    }

    if (anomalyType === 'EXCEED' || anomalyType === 'POST_EXCEED_DROP') {
      const sev = targetVal >= pol.limitValue * 1.3 ? 'HIGH' : 'MEDIUM'
      const vals = []
      for (let h = startHour; h <= endHour; h++) {
        const r = nextRows.find(x => x.hour === h)
        vals.push(`${bizDate} ${pad2(h)}:00 实测 ${r?.measuredValue ?? targetVal} ${pol.unit}（限值 ${pol.limitValue} ${pol.unit}，超标 ${round((r?.measuredValue ?? targetVal) / pol.limitValue, 2)} 倍）`)
      }
      makeClue('R001', startHour, endHour, targetVal, pol.limitValue, sev, vals)
      if (anomalyType === 'POST_EXCEED_DROP' && endHour < 23) {
        const dropVal = round(pol.limitValue * 0.28, 2)
        const dropPct = round((1 - dropVal / targetVal) * 100, 1)
        makeClue('R007', endHour + 1, endHour + 1, dropVal, round(pol.limitValue * 0.7), 'HIGH', [
          `${bizDate} ${pad2(endHour)}:00 超标峰值 ${targetVal} ${pol.unit} → ${pad2(endHour + 1)}:00 骤降至 ${dropVal} ${pol.unit}（降幅 ${dropPct}%）`
        ])
      }
    } else if (anomalyType === 'MISSING') {
      makeClue('R002', startHour, endHour, duration, 3, duration >= 6 ? 'HIGH' : 'MEDIUM', [
        `${bizDate} ${pad2(startHour)}:00-${pad2(endHour)}:00 连续缺失 ${duration} 小时数据，未见停运或检修报备`
      ])
    } else if (anomalyType === 'CONSTANT') {
      const cVal = round(pol.limitValue * (multiplier || 0.72), 2)
      makeClue('R003', startHour, endHour, cVal, duration, 'MEDIUM', [
        `${bizDate} ${pad2(startHour)}:00-${pad2(endHour)}:00 连续 ${duration} 小时读数锁定为 ${cVal} ${pol.unit}`
      ])
    } else if (anomalyType === 'STATUS') {
      const sVal = round(pol.limitValue * (multiplier || 0.85), 2)
      makeClue('R005', startHour, endHour, sVal, 0, 'HIGH', [
        `${bizDate} ${pad2(startHour)}:00-${pad2(endHour)}:00 标记为 STOPPED（停运），但实测值持续非零（${sVal} ${pol.unit}）`
      ])
    } else if (anomalyType === 'ZERO') {
      makeClue('R008', startHour, endHour, 0, 0, 'MEDIUM', [
        `${bizDate} ${pad2(startHour)}:00-${pad2(endHour)}:00 同步流量正常但实测浓度持续为 0 ${pol.unit}`
      ])
    } else if (anomalyType === 'EDGE') {
      const eVal = round(pol.limitValue * Math.max(0.9, Math.min(0.98, multiplier || 0.94)), 2)
      makeClue('R009', startHour, endHour, eVal, pol.limitValue, 'LOW', [
        `${bizDate} ${pad2(startHour)}:00-${pad2(endHour)}:00 连续 ${duration} 小时贴近限值 ${round((eVal / pol.limitValue) * 100, 1)}%（${eVal}/${pol.limitValue} ${pol.unit}）`
      ])
    } else {
      const jVal = round(pol.limitValue * Math.max(1.3, multiplier || 1.8), 2)
      makeClue('R004', startHour, startHour, jVal, round(pol.limitValue * 0.5), 'MEDIUM', [
        `${bizDate} ${pad2(startHour)}:00 实测值突跃至 ${jVal} ${pol.unit}，环比增幅超过 150%`
      ])
    }

    this.rebuildEventsForDate(bizDate)
    const aiResults = []
    if (runAi) {
      for (const c of createdClues) {
        const res = await this.assessClueAsync(c.id)
        aiResults.push({ clueId: c.id, ruleCode: c.ruleCode, confidence: res.confidence, jev: res.jev, citations: res.citations })
      }
      this.rebuildEventsForDate(bizDate)
    }
    this.rebuildRiskForAll(today)

    const afterMap = new Map(nextRows.map(r => [r.hour, r]))
    const afterSeries = []
    for (let h = 0; h < 24; h++) {
      const r = afterMap.get(h)
      afterSeries.push({
        hour: h,
        time: `${bizDate} ${pad2(h)}:00`,
        value: r ? r.measuredValue : null,
        status: r ? r.dataStatus : 'MISSING',
        injected: h >= startHour && h <= endHour
      })
    }

    const eventId = createdClues[0]?.eventId
    const affectedEvent = eventId ? this.getEventDetail(eventId)?.event || null : null
    const afterRisk = { score: ent.riskScore, level: ent.riskLevel }

    const simRecord = {
      id: Date.now(),
      bizDate,
      enterpriseId: ent.id,
      enterpriseName: ent.name,
      pointId: pt.id,
      pointName: pt.pointName,
      pollutantCode,
      pollutantName: pol.name,
      anomalyType,
      window: `${pad2(startHour)}:00-${pad2(endHour)}:59`,
      clueCount: createdClues.length,
      eventId,
      eventNo: affectedEvent?.eventNo || null,
      beforeRisk,
      afterRisk,
      operator,
      createdAt: fmtDateTimeSec(new Date())
    }
    this.simulations.unshift(simRecord)
    if (this.simulations.length > 50) this.simulations.length = 50

    this.audit(operator, 'SIMULATE_ANOMALY', 'SIMULATOR', affectedEvent?.eventNo || ent.id,
      `注入 ${ent.name} ${pt.pointName} ${pol.name} ${anomalyType}（${pad2(startHour)}:00-${pad2(endHour)}:59），生成 ${createdClues.length} 条线索`)

    return {
      record: simRecord,
      enterprise: { id: ent.id, name: ent.name, industry: ent.industry, region: ent.region },
      point: { id: pt.id, pointName: pt.pointName, pointType: pt.pointType },
      pollutant: pol,
      beforeSeries,
      afterSeries,
      beforeRisk,
      afterRisk,
      createdClues,
      affectedEvent,
      aiResults
    }
  }

  compareEnterprises(ids = []) {
    const unique = [...new Set(ids)].slice(0, 4)
    return unique.map(id => {
      const ent = this.enterprises.find(e => e.id === id)
      if (!ent) return null
      const snaps = this.riskSnapshots.get(ent.id) || []
      const latest = snaps[snaps.length - 1] || { factors: {} }
      const evs = this.events.filter(e => e.enterpriseId === ent.id)
      const tasks = this.tasks.filter(t => t.enterpriseId === ent.id)
      const closedTasks = tasks.filter(t => t.status === 'CLOSED').length
      const points = this.points.filter(p => p.enterpriseId === ent.id)
      return {
        id: ent.id,
        name: ent.name,
        industry: ent.industry,
        region: ent.region,
        managementLevel: ent.managementLevel,
        productionStatus: ent.productionStatus,
        riskScore: ent.riskScore,
        riskLevel: ent.riskLevel,
        pointCount: points.length,
        totalEvents: evs.length,
        pendingEvents: evs.filter(e => e.status !== 'CLOSED').length,
        highEvents: latest.factors?.highEvents ?? evs.filter(e => e.maxSeverity === 'HIGH').length,
        mediumEvents: latest.factors?.mediumEvents ?? evs.filter(e => e.maxSeverity === 'MEDIUM').length,
        lowEvents: latest.factors?.lowEvents ?? evs.filter(e => e.maxSeverity === 'LOW').length,
        dataCompleteness: latest.factors?.dataCompleteness ?? 96,
        totalTasks: tasks.length,
        pendingTasks: tasks.filter(t => t.status !== 'CLOSED').length,
        closureRate: tasks.length === 0 ? 100 : round((closedTasks * 100) / tasks.length, 1),
        riskTrend: snaps.slice(-7).map(s => ({ bizDay: s.bizDay, score: s.score }))
      }
    }).filter(Boolean)
  }

  audit(operator, action, targetType, targetId, detail) {
    this.auditLogs.unshift({
      id: this.seq.audit++,
      action,
      targetType,
      targetId: String(targetId),
      operator: operator || 'system',
      detail,
      createdAt: fmtDateTimeSec(new Date())
    })
    if (this.auditLogs.length > 500) this.auditLogs.length = 500
    this.schedulePersist()
  }
}

export const store = new PlatformStore()
