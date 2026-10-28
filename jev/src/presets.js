const presets = [
  {
    id: 'ticket',
    name: '客服工单分诊',
    badge: '客服',
    summary: '判断是否升级、归属团队与紧急程度',
    state:
      '工单 #A-2049（2026-10-27 14:12 创建）\n' +
      '客户购买无线降噪耳机，金额 899 元，签收 6 天。\n' +
      '客户反馈：充电盒无法充电，按客服指引重置两次仍无效，第二次联系时等待 12 分钟未接入人工。\n' +
      '客户要求全额退款，并投诉客服“态度敷衍”。\n' +
      '订单状态：已签收，未申请过售后；客户等级：金卡。',
    questions: [
      {
        id: 'q1',
        type: 'noul',
        prompt: '该工单需要升级给二线支持处理',
      },
      {
        id: 'q2',
        type: 'choice',
        prompt: '该工单应归属哪个处理团队？',
        options: [
          { id: 'refund', label: '退款组' },
          { id: 'tech', label: '技术支持组' },
          { id: 'logistics', label: '物流组' },
          { id: 'complaint', label: '投诉处理组' },
        ],
      },
      {
        id: 'q3',
        type: 'score',
        prompt: '该工单的紧急程度',
        scale: { min: 0, max: 4, step: 1, legend: ['低', '较低', '中等', '较高', '紧急'] },
      },
    ],
  },
  {
    id: 'emission',
    name: '排放数据异常判定',
    badge: '环境监测',
    summary: '小时数据异常、处置路径与严重程度',
    state:
      '企业：某热电有限公司，排口：3 号排口，时段：2026-10-27 14:00-15:00。\n' +
      'SO₂ 折算浓度 58 mg/m³（排放限值 50 mg/m³），前一小时为 31 mg/m³。\n' +
      '烟气流速 0.4 m/s（前 3 小时均值 8.6 m/s），氧含量 20.9%，烟气温度 32℃。\n' +
      '工况标记为“停炉检修”，但生产台账显示该时段 2 号机组仍在运行。\n' +
      '该小时缺失数据 2 条，自动监控设备最近一次校准在 11 个月前。',
    questions: [
      {
        id: 'q1',
        type: 'noul',
        prompt: '该小时数据应判定为异常',
      },
      {
        id: 'q2',
        type: 'choice',
        prompt: '推荐的处置路径',
        options: [
          { id: 'alert', label: '自动告警' },
          { id: 'review', label: '人工复核' },
          { id: 'invalid', label: '标记无效数据' },
          { id: 'none', label: '无需处理' },
        ],
      },
      {
        id: 'q3',
        type: 'score',
        prompt: '异常严重程度',
        scale: { min: 0, max: 4, step: 1, legend: ['正常', '轻微', '中等', '较重', '严重'] },
      },
    ],
  },
  {
    id: 'moderation',
    name: '评论内容审核',
    badge: '内容安全',
    summary: '是否人身攻击、处置动作与攻击性等级',
    state:
      '评论内容：“这家店就是垃圾，客服跟死人一样，大家千万别买，我祝老板早点倒闭。”\n' +
      '账号注册 7 天，历史 12 条评论中含 3 条被举报的辱骂记录。\n' +
      '该评论 2 小时内被不同用户举报 5 次，所属话题为商品评价。\n' +
      '平台规则：禁止人身攻击、侮辱性称呼与恶意诅咒，初犯可限流，屡犯可封禁。',
    questions: [
      {
        id: 'q1',
        type: 'noul',
        prompt: '该评论包含人身攻击',
      },
      {
        id: 'q2',
        type: 'choice',
        prompt: '应采取的处理动作',
        options: [
          { id: 'pass', label: '正常通过' },
          { id: 'limit', label: '限流' },
          { id: 'delete', label: '删除评论' },
          { id: 'ban', label: '封禁账号' },
        ],
      },
      {
        id: 'q3',
        type: 'score',
        prompt: '评论的攻击性等级',
        scale: { min: 0, max: 4, step: 1, legend: ['无', '轻微', '中等', '较强', '严重'] },
      },
    ],
  },
];

export default presets;
