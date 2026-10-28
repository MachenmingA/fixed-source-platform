const CJK_RE = /[\u4e00-\u9fff]+/g;
const LATIN_RE = /[a-z][a-z0-9-]+/g;

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'and', 'or', 'in', 'on',
  'for', 'this', 'that', 'it', 'should', 'does', 'do', 'with', 'by', 'as', 'at', 'from', 'which',
  '是否', '属于', '需要', '应该', '可以', '这个', '那个', '我们', '你们', '他们', '请问', '判断',
  '判定', '分类', '选项', '打分', '评分', '程度', '内容', '情况', '问题', '一种', '哪类', '哪个',
  '哪些', '什么', '如何', '怎么', '以及', '并且', '但是', '因为', '所以', '如果', '那么', '进行',
  '相关', '上述', '以下', '该', '将', '被', '把', '的', '了', '吗', '呢', '吧', '是', '有', '在',
  '和', '与', '或', '及', '为', '对', '从', '到', '中', '上', '下', '都', '也', '就', '很', '更',
  '最', '请', '并', '其', '之', '此', '这', '那', '个', '种', '条', '项', '给', '让', '使', '能',
  '会', '要', '需', '应', '可', '不', '没', '无', '未', '等', '各', '每', '若', '如', '则', '且',
  '而', '由', '于', '以', '所', '者', '地', '得', '着', '过', '又', '再', '还', '只', '才', '已',
  '正', '某', '本', '内', '外', '前', '后', '时', '应', '该', '需', '要', '请', '将', '把',
]);

const BAD_CUES = [
  '违规', '违法', '异常', '超标', '故障', '攻击', '辱骂', '投诉', '退款', '崩溃', '失败', '泄露',
  '抄袭', '威胁', '恶意', '风险', '错误', '报警', '停机', '损坏', '垃圾', '倒闭', '举报', '缺失',
  '偏离', '不符', '矛盾', '拒绝', '紧急', '严重', '超限', '恒值', '突变', '不一致',
];

const GOOD_CUES = [
  '正常', '合规', '合格', '稳定', '轻微', '已解决', '已修复', '无异常', '未发现', '通过', '良好',
  '优秀', '满意', '可接受', '普通', '无需', '不必', '一致', '符合', '有效',
];

const BAD_QUESTION_HINTS = [
  '异常', '违规', '攻击', '辱骂', '风险', '故障', '失败', '投诉', '紧急', '严重', '泄露', '抄袭',
  '虚假', '拒绝', '升级', '封禁', '删除', '告警', '错误', '缺失', '矛盾', '不符合', '包含',
];

const HIGH_URGENCY = ['紧急', '严重', '立即', '致命', '崩溃', '大面积', '屡犯', '封禁', '超标', '攻击', '威胁', '倒闭'];
const LOW_URGENCY = ['轻微', '一般', '偶发', '部分', '正常', '良好', '普通', '无需', '不必'];

function hash01(seed) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 0) % 100000) / 100000;
}

function tokenize(text) {
  const lower = String(text || '').toLowerCase();
  const tokens = [];
  for (const run of lower.match(CJK_RE) ?? []) {
    for (let i = 0; i < run.length; i += 1) {
      if (i < run.length - 1) tokens.push({ token: run.slice(i, i + 2), weight: 1 });
      tokens.push({ token: run[i], weight: 0.25 });
    }
  }
  for (const word of lower.match(LATIN_RE) ?? []) {
    tokens.push({ token: word, weight: 1 });
  }
  return tokens;
}

function focusTokens(text) {
  return tokenize(text).filter(({ token }) => !STOP_WORDS.has(token));
}

function coverageOf(tokens, stateSet) {
  let total = 0;
  let matched = 0;
  for (const { token, weight } of tokens) {
    total += weight;
    if (stateSet.has(token)) matched += weight;
  }
  return total > 0 ? matched / total : 0;
}

function countCues(text, cues) {
  return cues.reduce((count, cue) => (text.includes(cue) ? count + 1 : count), 0);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function softmax(logits) {
  const max = Math.max(...logits);
  const exps = logits.map((value) => Math.exp(value - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return exps.map((value) => value / total);
}

function snap(value, levels, step) {
  const min = levels[0].value;
  const index = Math.round((value - min) / step);
  return levels[clamp(index, 0, levels.length - 1)];
}

function decideNoul(question, stateText, stateSet, seedBase) {
  const focus = focusTokens(question.prompt);
  const coverage = coverageOf(focus, stateSet);
  const badCount = countCues(stateText, BAD_CUES);
  const goodCount = countCues(stateText, GOOD_CUES);
  const isBadQuestion = BAD_QUESTION_HINTS.some((hint) => question.prompt.includes(hint));
  const cueDelta = clamp((badCount - goodCount) / 4, -1, 1) * (isBadQuestion ? 1 : -1);
  const jitter = (hash01(`${seedBase}|noul|${question.id}`) - 0.5) * 0.08;

  let probability;
  if (coverage < 0.08) {
    probability = 0.5 + jitter;
  } else {
    probability = 0.18 + 0.6 * coverage + 0.24 * cueDelta + jitter;
  }
  probability = clamp(probability, 0.02, 0.98);

  return {
    noul: probability,
    confidence: clamp(0.25 + 0.45 * coverage + 0.3 * Math.abs(probability - 0.5) * 2, 0.28, 0.95),
    explain: `词面覆盖 ${Math.round(coverage * 100)}%，情境线索 ${cueDelta >= 0 ? '+' : ''}${cueDelta.toFixed(2)}`,
  };
}

function decideChoice(question, stateText, stateSet, seedBase) {
  const promptTokens = focusTokens(question.prompt);
  const temperature = 0.16;

  const scored = question.options.map((option) => {
    const optionTokens = focusTokens(option.label);
    const stateCoverage = coverageOf(optionTokens, stateSet);
    const promptOverlap = coverageOf(optionTokens, new Set(promptTokens.map((t) => t.token)));
    const prior = 1 / question.options.length;
    const jitter = (hash01(`${seedBase}|choice|${question.id}|${option.id}`) - 0.5) * 0.08;
    return {
      option,
      stateCoverage,
      logit: (0.55 * stateCoverage + 0.2 * promptOverlap + 0.15 * prior + jitter) / temperature,
    };
  });

  const probabilities = softmax(scored.map((entry) => entry.logit));
  const result = {};
  scored.forEach((entry, index) => {
    result[entry.option.id] = probabilities[index];
  });
  let bestIndex = 0;
  probabilities.forEach((probability, index) => {
    if (probability > probabilities[bestIndex]) bestIndex = index;
  });
  const best = scored[bestIndex];

  return {
    choice: best.option.id,
    probabilities: result,
    confidence: probabilities[bestIndex],
    explain: `最高词面覆盖 ${Math.round(best.stateCoverage * 100)}%，区分度 ${temperature}`,
  };
}

function decideScore(question, stateText, stateSet, seedBase) {
  const { levels, step } = question.scale;
  const focus = focusTokens(question.prompt);
  const coverage = coverageOf(focus, stateSet);
  const highHits = countCues(stateText, HIGH_URGENCY);
  const lowHits = countCues(stateText, LOW_URGENCY);
  const centerNormalized = clamp(
    0.45 + 0.16 * highHits - 0.16 * lowHits + 0.1 * coverage,
    0.02,
    0.98,
  );

  const sigma = 0.22;
  const logits = levels.map((level, index) => {
    const normalized = levels.length > 1 ? index / (levels.length - 1) : 0.5;
    const legendMatch = countCues(stateText, [level.label]) > 0 ? 0.5 : 0;
    const jitter = (hash01(`${seedBase}|score|${question.id}|${level.value}`) - 0.5) * 0.06;
    const distance = normalized - centerNormalized;
    return -(distance * distance) / (2 * sigma * sigma) + legendMatch + jitter;
  });
  const probabilities = softmax(logits);
  const expected = probabilities.reduce((sum, p, index) => sum + p * levels[index].value, 0);
  const snapped = snap(expected, levels, step);
  const bestProbability = Math.max(...probabilities);

  return {
    score: snapped.value,
    probabilities: Object.fromEntries(levels.map((level, index) => [level.value, probabilities[index]])),
    confidence: bestProbability,
    explain: `强度中心 ${(centerNormalized * 100).toFixed(0)}%，高线索 ${highHits} / 低线索 ${lowHits}，词面覆盖 ${Math.round(coverage * 100)}%`,
  };
}

export function decideHeuristic({ state, questions }) {
  const stateText = String(state || '').toLowerCase();
  const stateSet = new Set(tokenize(stateText).map((entry) => entry.token));
  const seedBase = `${stateText.slice(0, 400)}|${stateText.length}`;

  const byId = {};
  for (const question of questions) {
    if (question.type === 'noul') byId[question.id] = decideNoul(question, stateText, stateSet, seedBase);
    else if (question.type === 'choice') byId[question.id] = decideChoice(question, stateText, stateSet, seedBase);
    else byId[question.id] = decideScore(question, stateText, stateSet, seedBase);
  }
  return byId;
}

export const heuristicEngine = {
  id: 'heuristic',
  label: '本地启发式引擎',
  calibrated: false,
  description: '基于词面覆盖与线索词的确定性规则引擎，用于离线演示，概率未做统计校准。',
};
