export class ValidationError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

const QUESTION_TYPES = new Set(['noul', 'choice', 'score']);
const ENGINES = new Set(['auto', 'heuristic', 'typesafe', 'llm']);
const MAX_STATE_CHARS = 20000;
const MAX_QUESTIONS = 12;
const MAX_OPTIONS = 8;
const MAX_LEVELS = 11;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

function asNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function asText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeId(value, fallback) {
  const text = asText(value);
  if (/^[A-Za-z0-9_-]{1,32}$/.test(text)) return text;
  return fallback;
}

function buildScoreLevels(scale, questionIndex) {
  if (!scale || typeof scale !== 'object') {
    throw new ValidationError(`第 ${questionIndex + 1} 题缺少 score.scale`);
  }
  const min = asNumber(scale.min);
  const max = asNumber(scale.max);
  const step = asNumber(scale.step);
  if (min === null || max === null) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的 score.scale.min/max 必须是数字`);
  }
  if (max <= min) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的 score.scale.max 必须大于 min`);
  }
  const effectiveStep = step === null ? 1 : step;
  if (effectiveStep <= 0) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的 score.scale.step 必须大于 0`);
  }
  const count = Math.round((max - min) / effectiveStep) + 1;
  if (count < 2 || count > MAX_LEVELS) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的评分档位数需在 2 到 ${MAX_LEVELS} 之间`);
  }

  const legend = Array.isArray(scale.legend) ? scale.legend : null;
  if (legend && legend.length !== count) {
    throw new ValidationError(
      `第 ${questionIndex + 1} 题的 legend 数量（${legend.length}）与评分档位数（${count}）不一致`,
    );
  }

  return {
    min,
    max,
    step: effectiveStep,
    levels: Array.from({ length: count }, (_, i) => {
      const value = Number((min + i * effectiveStep).toFixed(6));
      const label = asText(legend?.[i]);
      return { value, label: label || `${value}` };
    }),
  };
}

function buildOptions(options, questionIndex) {
  if (!Array.isArray(options) || options.length < 2) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的 Choice 至少需要 2 个选项`);
  }
  if (options.length > MAX_OPTIONS) {
    throw new ValidationError(`第 ${questionIndex + 1} 题的 Choice 最多 ${MAX_OPTIONS} 个选项`);
  }

  const seen = new Set();
  return options.map((option, optionIndex) => {
    const label = asText(typeof option === 'string' ? option : option?.label);
    if (!label) {
      throw new ValidationError(`第 ${questionIndex + 1} 题的第 ${optionIndex + 1} 个选项缺少名称`);
    }
    if (label.length > 60) {
      throw new ValidationError(`第 ${questionIndex + 1} 题的第 ${optionIndex + 1} 个选项名称过长（上限 60 字）`);
    }
    const id = normalizeId(typeof option === 'string' ? null : option?.id, `opt${optionIndex + 1}`);
    if (seen.has(id)) {
      throw new ValidationError(`第 ${questionIndex + 1} 题存在重复的选项 id：${id}`);
    }
    seen.add(id);
    return { id, label };
  });
}

export function validateQuestion(question, index, usedIds) {
  if (!question || typeof question !== 'object') {
    throw new ValidationError(`第 ${index + 1} 题格式不正确`);
  }
  const type = asText(question.type).toLowerCase();
  if (!QUESTION_TYPES.has(type)) {
    throw new ValidationError(`第 ${index + 1} 题的类型必须是 noul / choice / score`);
  }
  const prompt = asText(question.prompt);
  if (!prompt) {
    throw new ValidationError(`第 ${index + 1} 题缺少 prompt`);
  }
  if (prompt.length > 500) {
    throw new ValidationError(`第 ${index + 1} 题的 prompt 过长（上限 500 字）`);
  }

  let id = normalizeId(question.id, `q${index + 1}`);
  if (usedIds.has(id)) id = `${id}_${index + 1}`;
  usedIds.add(id);

  const normalized = { id, type, prompt };
  if (type === 'choice') {
    normalized.options = buildOptions(question.options, index);
  }
  if (type === 'score') {
    const scale = buildScoreLevels(question.scale, index);
    normalized.scale = { ...scale };
    normalized.legend = scale.levels.map((level) => level.label);
  }
  return normalized;
}

export function validateRequest(body) {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('请求体必须是 JSON 对象');
  }

  const state = typeof body.state === 'string' ? body.state : '';
  if (!state.trim()) {
    throw new ValidationError('state 不能为空');
  }
  if (state.length > MAX_STATE_CHARS) {
    throw new ValidationError(`state 过长（上限 ${MAX_STATE_CHARS} 字）`);
  }

  if (!Array.isArray(body.questions) || body.questions.length === 0) {
    throw new ValidationError('questions 至少需要 1 个问题');
  }
  if (body.questions.length > MAX_QUESTIONS) {
    throw new ValidationError(`questions 最多 ${MAX_QUESTIONS} 个问题`);
  }

  const usedIds = new Set();
  const questions = body.questions.map((question, index) => validateQuestion(question, index, usedIds));

  const thresholdValue = asNumber(body.threshold);
  const threshold = thresholdValue === null ? 0.8 : thresholdValue;
  if (threshold < 0.5 || threshold > 0.99) {
    throw new ValidationError('threshold 需在 0.5 到 0.99 之间');
  }

  const engine = asText(body.engine).toLowerCase() || 'auto';
  if (!ENGINES.has(engine)) {
    throw new ValidationError('engine 必须是 auto / heuristic / typesafe / llm');
  }

  return { state, questions, threshold, engine };
}

function normalizeProbabilities(raw, size, resolveKey) {
  const collected = new Array(size).fill(null);

  const assign = (key, value) => {
    const probability = asNumber(value);
    if (probability === null) return;
    const index = resolveKey(key);
    if (index >= 0 && index < size) collected[index] = clamp01(probability);
  };

  if (Array.isArray(raw)) {
    raw.forEach((entry, index) => {
      if (typeof entry === 'number') {
        if (index < size) collected[index] = clamp01(entry);
        return;
      }
      if (!entry || typeof entry !== 'object') return;
      const key = entry.id ?? entry.key ?? entry.option ?? entry.label ?? entry.value;
      const probability = entry.probability ?? entry.prob ?? entry.p;
      if (key !== undefined && probability !== undefined) assign(key, probability);
    });
  } else if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw)) {
      assign(key, typeof value === 'object' && value !== null ? value.probability ?? value.prob ?? value.p : value);
    }
  }

  const total = collected.reduce((sum, value) => sum + (value ?? 0), 0);
  if (total <= 0) {
    const uniform = size ? 1 / size : 0;
    return new Array(size).fill(uniform);
  }
  return collected.map((value) => (value ?? 0) / total);
}

function resolveOptionKey(options) {
  return (key) => {
    const text = String(key);
    const byId = options.findIndex((option) => option.id === text);
    if (byId >= 0) return byId;
    return options.findIndex((option) => option.label === text);
  };
}

function resolveLevelKey(levels) {
  return (key) => {
    const text = String(key);
    const byLabel = levels.findIndex((level) => level.label === text);
    if (byLabel >= 0) return byLabel;
    const numeric = asNumber(key);
    if (numeric === null) return -1;
    return levels.findIndex((level) => Math.abs(level.value - numeric) < 1e-9);
  };
}

function resolveChoiceSelection(raw, options) {
  const choiceRaw = raw?.choice;
  const candidate = choiceRaw && typeof choiceRaw === 'object'
    ? choiceRaw.id ?? choiceRaw.label ?? choiceRaw.value
    : choiceRaw ?? raw?.selected ?? raw?.selectedId;
  if (candidate === undefined || candidate === null) return null;
  const text = String(candidate);
  const byId = options.find((option) => option.id === text);
  if (byId) return byId.id;
  const byLabel = options.find((option) => option.label === text);
  return byLabel ? byLabel.id : null;
}

function snapToLevel(value, levels) {
  let best = levels[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const level of levels) {
    const distance = Math.abs(level.value - value);
    if (distance < bestDistance) {
      best = level;
      bestDistance = distance;
    }
  }
  return best;
}

function deriveConfidence(type, probability, maxProbability) {
  if (type === 'noul') return clamp01(0.5 + Math.abs(probability - 0.5));
  return clamp01(maxProbability);
}

export function finalizeResult(question, raw, threshold) {
  const payload = raw && typeof raw === 'object' ? raw : {};
  const providedConfidence = asNumber(payload.confidence ?? payload.conf);
  const confidence = providedConfidence === null ? null : clamp01(providedConfidence);

  const base = {
    questionId: question.id,
    type: question.type,
    prompt: question.prompt,
    explain: typeof payload.explain === 'string' ? payload.explain : null,
    confidence: confidence ?? 0,
    routing: 'review',
  };

  if (question.type === 'noul') {
    const noulRaw = payload.noul;
    const noulValue = noulRaw && typeof noulRaw === 'object' ? noulRaw.probability ?? noulRaw.p : noulRaw;
    const candidate = asNumber(
      noulValue ??
      payload.noulProbability ??
      payload.probability ??
      payload.p ??
      (typeof payload.answer === 'number' ? payload.answer : null),
    );
    const probability = clamp01(candidate ?? 0.5);
    base.noul = {
      probability,
      verdict: probability >= 0.5 ? 'true' : 'false',
    };
    base.confidence = confidence ?? deriveConfidence('noul', probability, probability);
    const autoTrue = probability >= threshold;
    const autoFalse = probability <= 1 - threshold;
    base.routing = autoTrue || autoFalse ? 'auto' : 'review';
    return base;
  }

  if (question.type === 'choice') {
    const probabilityList = normalizeProbabilities(
      payload.probabilities ?? payload.options,
      question.options.length,
      resolveOptionKey(question.options),
    );
    const probabilities = question.options.map((option, index) => ({
      id: option.id,
      label: option.label,
      probability: Number(probabilityList[index].toFixed(4)),
    }));
    const maxProbability = Math.max(...probabilities.map((entry) => entry.probability));
    const selectedId = resolveChoiceSelection(payload, question.options)
      ?? probabilities.reduce((best, entry) => (entry.probability > best.probability ? entry : best)).id;
    const selected = probabilities.find((entry) => entry.id === selectedId);
    base.choice = {
      selectedId,
      selectedLabel: selected?.label ?? '',
      probabilities,
    };
    base.confidence = confidence ?? deriveConfidence('choice', 0, maxProbability);
    base.routing = maxProbability >= threshold ? 'auto' : 'review';
    return base;
  }

  const { levels, min, max, step } = question.scale;
  const probabilityList = normalizeProbabilities(
    payload.probabilities ?? payload.scores,
    levels.length,
    resolveLevelKey(levels),
  );
  const probabilities = levels.map((level, index) => ({
    value: level.value,
    label: level.label,
    probability: Number(probabilityList[index].toFixed(4)),
  }));
  const rawScore = asNumber(payload.score ?? payload.value ?? payload.rating);
  const fallbackScore = probabilities.reduce((sum, entry) => sum + entry.value * entry.probability, 0);
  const snapped = snapToLevel(rawScore ?? fallbackScore, levels);
  const maxProbability = Math.max(...probabilities.map((entry) => entry.probability));
  base.score = {
    value: snapped.value,
    label: snapped.label,
    min,
    max,
    step,
    legend: question.legend,
    probabilities,
  };
  base.confidence = confidence ?? deriveConfidence('score', 0, maxProbability);
  base.routing = maxProbability >= threshold ? 'auto' : 'review';
  return base;
}

export function finalizeResults(questions, rawById, threshold) {
  return questions.map((question) => finalizeResult(question, rawById?.[question.id], threshold));
}
