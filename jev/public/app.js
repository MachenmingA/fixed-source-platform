const $ = (selector, root = document) => root.querySelector(selector);

const ICON = {
  trash: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2m-6 0 .7 10h6.6L14 6M9 9v5m2-5v5"/></svg>',
  copy: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h1"/></svg>',
  tick: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3.5 3.5L15 7"/></svg>',
};

const TYPE_LABELS = { noul: 'Noul · 是否成立', choice: 'Choice · 单选', score: 'Score · 评分' };
const DEFAULT_LEGENDS = {
  2: ['低', '高'],
  3: ['低', '中', '高'],
  4: ['低', '中低', '中高', '高'],
  5: ['低', '较低', '中等', '较高', '高'],
};

const state = {
  presets: [],
  questions: [],
  stateText: '',
  threshold: 0.8,
  engine: 'auto',
  health: null,
  lastRun: null,
  history: [],
  running: false,
  dirty: false,
  activePreset: null,
};

const els = {
  presets: $('#presets'),
  stateInput: $('#state-input'),
  stateCount: $('#state-count'),
  clearState: $('#clear-state'),
  questions: $('#questions'),
  questionsCount: $('#questions-count'),
  run: $('#run-btn'),
  engineSelect: $('#engine-select'),
  engineNote: $('#engine-note'),
  threshold: $('#threshold-range'),
  thresholdValue: $('#threshold-value'),
  export: $('#export-btn'),
  results: $('#results'),
  resultMeta: $('#result-meta'),
  history: $('#history'),
  clearHistory: $('#clear-history'),
  toast: $('#toast'),
  footerEngine: $('#footer-engine'),
};

let toastTimer = 0;
let uidCounter = 0;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function uid(prefix) {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}${uidCounter.toString(36)}`.slice(0, 30);
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function percent(probability, digits = 0) {
  return `${(probability * 100).toFixed(digits)}%`;
}

function toast(message, tone = '') {
  els.toast.textContent = message;
  els.toast.className = `toast show ${tone}`.trim();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.className = 'toast';
  }, 2800);
}

function markDirty() {
  if (!state.lastRun) return;
  state.dirty = true;
  renderResultMeta();
}

/* ---------- 场景预设 ---------- */

function renderPresets() {
  els.presets.innerHTML = state.presets.map((preset) => `
    <button class="preset ${state.activePreset === preset.id ? 'active' : ''}" type="button"
      data-preset="${escapeHtml(preset.id)}" title="${escapeHtml(preset.summary || '')}">
      <span class="dot"></span>${escapeHtml(preset.name)}
    </button>
  `).join('');
}

function loadPreset(id) {
  const preset = state.presets.find((item) => item.id === id);
  if (!preset) return;
  state.activePreset = id;
  state.stateText = preset.state;
  state.questions = deepClone(preset.questions);
  state.lastRun = null;
  state.dirty = false;
  els.stateInput.value = state.stateText;
  updateStateCount();
  renderPresets();
  renderQuestions();
  renderResults();
  renderResultMeta();
  els.export.disabled = true;
  toast(`已载入场景：${preset.name}`);
}

/* ---------- 上下文 ---------- */

function updateStateCount() {
  els.stateCount.textContent = `${state.stateText.length} 字`;
}

/* ---------- 问题编辑器 ---------- */

function scoreValues(question) {
  const { min, max, step } = question.scale;
  if (![min, max, step].every((value) => typeof value === 'number' && Number.isFinite(value))) return [];
  if (step <= 0 || max <= min) return [];
  const count = Math.round((max - min) / step) + 1;
  if (count < 2 || count > 11) return [];
  return Array.from({ length: count }, (_, index) => Number((min + index * step).toFixed(6)));
}

function ensureLegend(question) {
  const values = scoreValues(question);
  if (!values.length) {
    question.legend = question.legend || [];
    return;
  }
  const defaults = DEFAULT_LEGENDS[values.length] || [];
  const previous = Array.isArray(question.legend) ? question.legend : [];
  question.legend = values.map((value, index) => {
    const label = previous[index];
    return typeof label === 'string' && label.trim() ? label : defaults[index] || String(value);
  });
}

function choiceBody(question) {
  return `
    <div class="options">
      ${question.options.map((option, index) => `
        <div class="option-row" data-option="${escapeHtml(option.id)}">
          <span class="option-index">${String.fromCharCode(65 + index)}</span>
          <input class="text-input" data-opt-label value="${escapeHtml(option.label)}" maxlength="60"
            aria-label="选项 ${index + 1} 名称" placeholder="选项名称" />
          <button class="icon-btn danger" type="button" data-act="remove-option"
            aria-label="删除选项" title="删除选项" ${question.options.length <= 2 ? 'disabled' : ''}>
            ${ICON.trash}
          </button>
        </div>
      `).join('')}
      <button class="link-btn" type="button" data-act="add-option" ${question.options.length >= 8 ? 'disabled' : ''}>
        + 添加选项
      </button>
    </div>
  `;
}

function scoreBody(question) {
  ensureLegend(question);
  const values = scoreValues(question);
  return `
    <div class="scale-grid">
      <label class="scale-field"><span>最小值</span>
        <input type="number" data-scale="min" value="${question.scale.min}" step="any" aria-label="评分最小值" />
      </label>
      <label class="scale-field"><span>最大值</span>
        <input type="number" data-scale="max" value="${question.scale.max}" step="any" aria-label="评分最大值" />
      </label>
      <label class="scale-field"><span>步长</span>
        <input type="number" data-scale="step" value="${question.scale.step}" step="any" min="0.01" aria-label="评分步长" />
      </label>
    </div>
    <div class="legend-grid">
      ${values.map((value, index) => `
        <label class="legend-item">
          <span>${value}</span>
          <input data-legend="${index}" value="${escapeHtml(question.legend[index] || '')}"
            maxlength="20" aria-label="档位 ${value} 的说明" />
        </label>
      `).join('')}
    </div>
  `;
}

function questionTemplate(question, index) {
  const promptLabel = question.type === 'noul'
    ? '判断陈述（是否成立）'
    : question.type === 'choice' ? '问题' : '评分对象';
  const placeholder = question.type === 'noul'
    ? '例如：该工单需要升级给二线支持处理'
    : question.type === 'choice' ? '例如：该工单应归属哪个团队？' : '例如：该工单的紧急程度';
  return `
    <article class="qcard" data-id="${escapeHtml(question.id)}">
      <div class="qhead">
        <span class="qindex">Q${index + 1}</span>
        <span class="qtype ${question.type}">${TYPE_LABELS[question.type]}</span>
        <div class="qactions">
          <button class="icon-btn" type="button" data-act="duplicate" title="复制问题" aria-label="复制问题">${ICON.copy}</button>
          <button class="icon-btn danger" type="button" data-act="delete" title="删除问题" aria-label="删除问题">${ICON.trash}</button>
        </div>
      </div>
      <label class="field">
        <span class="field-label">${promptLabel}</span>
        <input class="text-input" data-field="prompt" value="${escapeHtml(question.prompt)}"
          maxlength="500" placeholder="${placeholder}" />
      </label>
      ${question.type === 'choice' ? choiceBody(question) : ''}
      ${question.type === 'score' ? scoreBody(question) : ''}
    </article>
  `;
}

function renderQuestions() {
  els.questions.innerHTML = state.questions.map(questionTemplate).join('');
  els.questionsCount.textContent = `${state.questions.length} 题`;
  els.run.disabled = state.running || state.questions.length === 0;
}

function makeQuestion(type) {
  if (type === 'choice') {
    return {
      id: uid('q'),
      type,
      prompt: '应选择哪个选项？',
      options: [
        { id: uid('o'), label: '选项 A' },
        { id: uid('o'), label: '选项 B' },
      ],
    };
  }
  if (type === 'score') {
    return {
      id: uid('q'),
      type,
      prompt: '该对象的严重程度',
      scale: { min: 0, max: 4, step: 1 },
      legend: [...DEFAULT_LEGENDS[5]],
    };
  }
  return { id: uid('q'), type: 'noul', prompt: '该段内容存在明显风险' };
}

function findQuestion(element) {
  const card = element.closest('.qcard');
  if (!card) return null;
  return state.questions.find((question) => question.id === card.dataset.id) || null;
}

/* ---------- 结果 ---------- */

function engineLabel(engine) {
  if (engine === 'typesafe') return 'TypeSafe Jev';
  if (engine === 'llm') return state.health?.engines?.llm?.label || 'LLM';
  return '本地启发式';
}

function routingOf(result, threshold) {
  if (result.type === 'noul') {
    const probability = result.noul.probability;
    return probability >= threshold || probability <= 1 - threshold ? 'auto' : 'review';
  }
  if (result.type === 'choice') {
    const max = Math.max(...result.choice.probabilities.map((entry) => entry.probability));
    return max >= threshold ? 'auto' : 'review';
  }
  return result.confidence >= threshold ? 'auto' : 'review';
}

function routeBadge(routing) {
  return routing === 'auto'
    ? '<span class="route auto" title="概率越过阈值，可直接自动化">自动决策</span>'
    : '<span class="route review" title="概率未越过阈值，建议人工复核">人工复核</span>';
}

function updateRoutingUI() {
  if (!state.lastRun) return;
  const articles = els.results.querySelectorAll('.result');
  state.lastRun.results.forEach((result, index) => {
    const article = articles[index];
    if (!article) return;
    const routing = routingOf(result, state.threshold);
    const badge = article.querySelector('.route');
    if (badge) {
      badge.className = `route ${routing}`;
      badge.textContent = routing === 'auto' ? '自动决策' : '人工复核';
      badge.title = routing === 'auto'
        ? '概率越过阈值，可直接自动化'
        : '概率未越过阈值，建议人工复核';
    }
    if (result.type === 'noul') {
      const marker = article.querySelector('.threshold-mark');
      if (marker) {
        const probability = result.noul.probability;
        const cutoff = probability >= 0.5 ? state.threshold : 1 - state.threshold;
        marker.style.left = `${cutoff * 100}%`;
        marker.parentElement.title = `白线为判定阈值 ${state.threshold.toFixed(2)}`;
      }
    }
  });
}

function resultTemplate(result) {
  const routing = routingOf(result, state.threshold);
  const confidence = percent(result.confidence, 0);
  const explain = result.explain ? `<span class="explain">${escapeHtml(result.explain)}</span>` : '<span class="explain"></span>';
  const raw = `<details><summary>查看原始字段</summary><pre>${escapeHtml(JSON.stringify(result, null, 2))}</pre></details>`;

  if (result.type === 'noul') {
    const probability = result.noul.probability;
    const verdict = result.noul.verdict === 'true' ? '成立' : '不成立';
    const marker = probability >= 0.5 ? state.threshold : 1 - state.threshold;
    return `
      <article class="result">
        <div class="result-head">
          <span class="rtype noul">Noul</span>
          <span class="rprompt">${escapeHtml(result.prompt)}</span>
        </div>
        <div class="noul-main">
          <div class="big-prob">${(probability * 100).toFixed(probability >= 0.995 || probability <= 0.005 ? 0 : 1)}<span>%</span></div>
          <span class="verdict-chip ${result.noul.verdict}">${verdict}</span>
        </div>
        <div class="bar" title="白线为判定阈值 ${state.threshold.toFixed(2)}">
          <div class="fill" style="width:${probability * 100}%"></div>
          <div class="threshold-mark" style="left:${marker * 100}%"></div>
        </div>
        <div class="result-foot">
          <span class="conf">置信度 ${confidence}</span>
          ${routeBadge(routing)}
          ${explain}
        </div>
        ${raw}
      </article>
    `;
  }

  if (result.type === 'choice') {
    const max = Math.max(...result.choice.probabilities.map((entry) => entry.probability));
    const rows = result.choice.probabilities.map((entry) => {
      const selected = entry.id === result.choice.selectedId;
      return `
        <div class="choice-row ${selected ? 'selected' : ''}">
          <div class="choice-bar" style="width:${entry.probability * 100}%"></div>
          <span class="choice-label">
            <span class="tick">${ICON.tick}</span>${escapeHtml(entry.label)}
          </span>
          <span class="choice-prob">${percent(entry.probability, 1)}</span>
        </div>
      `;
    }).join('');
    return `
      <article class="result">
        <div class="result-head">
          <span class="rtype choice">Choice</span>
          <span class="rprompt">${escapeHtml(result.prompt)}</span>
        </div>
        <div class="choice-list">${rows}</div>
        <div class="result-foot" style="margin-top:10px">
          <span class="conf">选中 ${escapeHtml(result.choice.selectedLabel)} · 最高 ${percent(max, 1)}</span>
          ${routeBadge(routing)}
          ${explain}
        </div>
        ${raw}
      </article>
    `;
  }

  const score = result.score;
  const bars = score.probabilities.map((entry) => `
    <div class="score-bar-row ${entry.value === score.value ? 'active' : ''}">
      <span>${entry.value}</span>
      <span class="track"><span class="fill" style="width:${entry.probability * 100}%"></span></span>
      <span>${percent(entry.probability, 1)}</span>
    </div>
  `).join('');
  const pills = score.legend.map((label, index) => {
    const active = score.probabilities[index]?.value === score.value;
    return `<span class="legend-pill ${active ? 'active' : ''}">${escapeHtml(label)}</span>`;
  }).join('');
  return `
    <article class="result">
      <div class="result-head">
        <span class="rtype score">Score</span>
        <span class="rprompt">${escapeHtml(result.prompt)}</span>
      </div>
      <div class="score-main">
        <div class="big-score">${score.value}<small>/ ${score.max}</small></div>
        <span class="score-label">${escapeHtml(score.label)}</span>
      </div>
      <div class="score-bars">${bars}</div>
      <div class="legend-pills">${pills}</div>
      <div class="result-foot">
        <span class="conf">置信度 ${confidence}</span>
        ${routeBadge(routing)}
        ${explain}
      </div>
      ${raw}
    </article>
  `;
}

function renderResultMeta() {
  if (!state.lastRun) {
    els.resultMeta.innerHTML = '';
    return;
  }
  const run = state.lastRun;
  const uncalibratedTitle = run.engine === 'llm'
    ? '通用大模型生成的概率未经统计校准'
    : '本地引擎概率未做统计校准，仅用于演示';
  const badges = [
    `<span class="badge info"><span class="dot"></span>${escapeHtml(engineLabel(run.engine))}</span>`,
    run.calibrated
      ? '<span class="badge ok">已校准</span>'
      : `<span class="badge warn" title="${uncalibratedTitle}">未校准 · ${run.engine === 'llm' ? 'LLM' : '演示'}</span>`,
    `<span class="badge">${run.latencyMs}ms</span>`,
  ];
  if (run.fellBack) {
    badges.push(`<span class="badge warn" title="${escapeHtml(run.fallbackReason || '')}">已降级</span>`);
  }
  if (state.dirty) {
    badges.push('<span class="badge">输入已修改</span>');
  }
  els.resultMeta.innerHTML = badges.join('');
}

function renderResults() {
  renderResultMeta();
  if (!state.lastRun) {
    els.results.innerHTML = `
      <div class="empty-state">
        <div class="empty-diagram" aria-hidden="true">
          <span class="prim noul">Noul</span>
          <span class="prim choice">Choice</span>
          <span class="prim score">Score</span>
          <span class="arrow">→</span>
          <span class="prob">p</span>
        </div>
        <h3>还没有决策结果</h3>
        <p>在左侧填入上下文并配置问题，运行后会在这里看到每个判断的概率、置信度与分流建议。</p>
      </div>
    `;
    return;
  }

  const results = state.lastRun.results || [];
  if (!results.length) {
    els.results.innerHTML = '<div class="empty-state"><h3>本次没有返回结果</h3><p>请检查问题配置后重试。</p></div>';
    return;
  }
  els.results.innerHTML = results.map(resultTemplate).join('');
  if (state.lastRun.fellBack) {    els.results.insertAdjacentHTML('afterbegin', `
      <p class="engine-note" style="margin:0">
        <strong>已降级到本地引擎：</strong>${escapeHtml(state.lastRun.fallbackReason || 'TypeSafe 调用未成功')}
      </p>
    `);
  }
}

/* ---------- 运行 ---------- */

function collectQuestions() {
  if (!state.stateText.trim()) throw new Error('请先填写上下文 State');
  if (!state.questions.length) throw new Error('请至少添加一个问题');

  return state.questions.map((question, index) => {
    const prompt = question.prompt.trim();
    if (!prompt) throw new Error(`Q${index + 1} 的问题描述不能为空`);
    if (question.type === 'choice') {
      const options = question.options
        .map((option) => ({ id: option.id, label: option.label.trim() }))
        .filter((option) => option.label);
      if (options.length < 2) throw new Error(`Q${index + 1} 至少需要 2 个非空选项`);
      return { id: question.id, type: 'choice', prompt, options };
    }
    if (question.type === 'score') {
      const values = scoreValues(question);
      if (values.length < 2) throw new Error(`Q${index + 1} 的评分档位配置不合法`);
      ensureLegend(question);
      return {
        id: question.id,
        type: 'score',
        prompt,
        scale: { ...question.scale },
        legend: [...question.legend],
      };
    }
    return { id: question.id, type: 'noul', prompt };
  });
}

async function runDecision() {
  if (state.running) return;
  let questions;
  try {
    questions = collectQuestions();
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  state.running = true;
  els.run.classList.add('loading');
  els.run.disabled = true;
  const label = els.run.querySelector('span');
  const previousLabel = label.textContent;
  label.textContent = '推理中…';

  try {
    const response = await fetch('/api/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state: state.stateText,
        questions,
        engine: state.engine,
        threshold: state.threshold,
      }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `请求失败（HTTP ${response.status}）`);
    }

    state.lastRun = data;
    state.dirty = false;
    pushHistory(data);
    renderResults();
    els.export.disabled = false;
    const suffix = data.fellBack ? '（已降级）' : '';
    toast(`决策完成 · ${engineLabel(data.engine)} · ${data.latencyMs}ms${suffix}`, 'success');
  } catch (error) {
    const message = error.name === 'TimeoutError' ? '请求超时（60s）' : error.message;
    toast(message, 'error');
    if (!state.lastRun) {
      els.results.innerHTML = `
        <div class="empty-state">
          <h3>运行失败</h3>
          <p>${escapeHtml(message)}</p>
        </div>
      `;
    }
  } finally {
    state.running = false;
    els.run.classList.remove('loading');
    els.run.disabled = state.questions.length === 0;
    label.textContent = previousLabel;
  }
}

/* ---------- 历史记录 ---------- */

const HISTORY_KEY = 'jev.history.v1';

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    state.history = Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    state.history = [];
  }
}

function persistHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 10)));
  } catch {
    // 隐私模式下 localStorage 不可用时静默跳过
  }
}

function historySummary(run) {
  const first = run?.results?.[0];
  if (!first) return '无结果';
  if (first.type === 'noul') return `p=${first.noul.probability.toFixed(2)}`;
  if (first.type === 'choice') return first.choice.selectedLabel;
  return `score=${first.score.value}`;
}

function pushHistory(run) {
  const entry = {
    at: Date.now(),
    stateText: state.stateText,
    questions: deepClone(state.questions),
    threshold: state.threshold,
    engine: state.engine,
    run,
  };
  state.history.unshift(entry);
  state.history = state.history.slice(0, 10);
  persistHistory();
  renderHistory();
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString('zh-CN', { hour12: false });
  return sameDay ? time : `${date.getMonth() + 1}/${date.getDate()} ${time}`;
}

function renderHistory() {
  els.history.innerHTML = state.history.map((entry, index) => {
    const title = (entry.stateText || '').split('\n')[0].slice(0, 40) || '空白上下文';
    return `
      <button class="history-item" type="button" data-history="${index}">
        <span class="history-main">
          <span class="history-title">${escapeHtml(title)}</span>
          <span class="history-sub">${formatTime(entry.at)} · ${escapeHtml(engineLabel(entry.run?.engine))} · ${entry.run?.latencyMs ?? '-'}ms</span>
        </span>
        <span class="history-mini">${escapeHtml(historySummary(entry.run))}</span>
      </button>
    `;
  }).join('');
  els.clearHistory.disabled = state.history.length === 0;
}

function restoreHistory(index) {
  const entry = state.history[index];
  if (!entry) return;
  state.stateText = entry.stateText;
  state.questions = deepClone(entry.questions);
  state.threshold = entry.threshold;
  state.engine = entry.engine;
  state.lastRun = entry.run;
  state.dirty = false;
  state.activePreset = null;

  els.stateInput.value = state.stateText;
  els.engineSelect.value = state.engine;
  els.threshold.value = Math.round(state.threshold * 100);
  updateStateCount();
  syncThresholdUI();
  renderPresets();
  renderQuestions();
  renderResults();
  renderEngineNote();
  els.export.disabled = false;
  toast('已回填该次运行');
}

/* ---------- 引擎说明 ---------- */

function renderEngineNote() {
  const status = state.health?.engines;
  const typesafeReady = Boolean(status?.typesafe?.available);
  const llmReady = Boolean(status?.llm?.available);
  const llmLabel = status?.llm?.label || 'LLM';
  const llmModel = status?.llm?.model || '';
  let llmHost = '模型服务';
  try {
    llmHost = new URL(status?.llm?.baseUrl).host;
  } catch {
    // 保持默认文案
  }

  let text;
  if (state.engine === 'typesafe') {
    text = typesafeReady
      ? '<strong>TypeSafe Jev：</strong>已配置 API Key，调用官方接口；失败时自动降级到本地引擎。'
      : '<strong>TypeSafe 未配置 Key：</strong>运行时会自动降级到本地启发式引擎。在 .env 中设置 TYPESAFE_API_KEY 后重启即可切换。';
  } else if (state.engine === 'llm') {
    text = llmReady
      ? `<strong>${escapeHtml(llmLabel)}${llmModel ? `（${escapeHtml(llmModel)}）` : ''}：</strong>上下文会发送至 ${escapeHtml(llmHost)} 生成结构化概率；概率未做统计校准，调用失败会自动降级到本地引擎。`
      : '<strong>LLM 未配置：</strong>在 .env 中设置 LLM_API_KEY 与 LLM_MODEL 后重启；运行时会降级到本地引擎。';
  } else if (state.engine === 'heuristic') {
    text = '<strong>本地启发式：</strong>基于词面覆盖与线索词的规则引擎，离线可用，概率未做统计校准，仅用于演示。';
  } else if (typesafeReady) {
    text = '<strong>自动：</strong>已配置 TypeSafe，优先调用 Jev；调用失败时降级到本地引擎。';
  } else if (llmReady) {
    text = `<strong>自动：</strong>未配置 TypeSafe，当前使用 ${escapeHtml(llmLabel)}（概率未校准）；调用失败会降级到本地引擎。`;
  } else {
    text = '<strong>自动：</strong>未配置外部模型，当前使用本地启发式引擎（未校准）。';
  }
  els.engineNote.innerHTML = text;

  if (els.footerEngine) {
    const providers = [];
    if (typesafeReady) providers.push('TypeSafe');
    if (llmReady) providers.push(llmLabel);
    els.footerEngine.textContent = providers.length
      ? `当前环境：已配置 ${providers.join(' · ')}，失败时自动降级到本地引擎`
      : '当前环境：未配置外部模型，离线引擎可用';
  }
}

/* ---------- 阈值 ---------- */

function syncThresholdUI() {
  els.threshold.value = Math.round(state.threshold * 100);
  els.thresholdValue.textContent = state.threshold.toFixed(2);
  const min = Number(els.threshold.min) || 50;
  const max = Number(els.threshold.max) || 99;
  const ratio = ((state.threshold * 100 - min) / (max - min)) * 100;
  els.threshold.style.setProperty('--fill', `${ratio}%`);
}

/* ---------- 导出 ---------- */

function exportRun() {
  if (!state.lastRun) return;
  const payload = {
    exportedAt: new Date().toISOString(),
    engine: state.lastRun.engine,
    calibrated: state.lastRun.calibrated,
    threshold: state.threshold,
    state: state.stateText,
    questions: collectQuestionsSafe(),
    response: state.lastRun,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `jev-decision-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  toast('已导出 JSON', 'success');
}

function collectQuestionsSafe() {
  try {
    return collectQuestions();
  } catch {
    return deepClone(state.questions);
  }
}

/* ---------- 事件绑定 ---------- */

els.stateInput.addEventListener('input', () => {
  state.stateText = els.stateInput.value;
  updateStateCount();
  markDirty();
});

els.clearState.addEventListener('click', () => {
  state.stateText = '';
  els.stateInput.value = '';
  updateStateCount();
  markDirty();
  els.stateInput.focus();
});

els.presets.addEventListener('click', (event) => {
  const button = event.target.closest('[data-preset]');
  if (button) loadPreset(button.dataset.preset);
});

document.querySelector('.add-row').addEventListener('click', (event) => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  if (state.questions.length >= 12) {
    toast('最多 12 个问题', 'error');
    return;
  }
  state.questions.push(makeQuestion(button.dataset.add));
  renderQuestions();
  markDirty();
});

els.questions.addEventListener('input', (event) => {
  const question = findQuestion(event.target);
  if (!question) return;
  const field = event.target.dataset.field;
  if (field) {
    question[field] = event.target.value;
    markDirty();
    return;
  }
  const optionRow = event.target.closest('[data-option]');
  if (optionRow && event.target.dataset.optLabel !== undefined) {
    const option = question.options.find((item) => item.id === optionRow.dataset.option);
    if (option) {
      option.label = event.target.value;
      markDirty();
    }
    return;
  }
  if (event.target.dataset.legend !== undefined) {
    const index = Number(event.target.dataset.legend);
    question.legend[index] = event.target.value;
    markDirty();
  }
});

els.questions.addEventListener('change', (event) => {
  if (event.target.dataset.scale === undefined) return;
  const question = findQuestion(event.target);
  if (!question) return;
  const card = event.target.closest('.qcard');
  const read = (name) => Number($(`[data-scale="${name}"]`, card).value);
  const scale = { min: read('min'), max: read('max'), step: read('step') };
  const values = scoreValues({ scale });
  if (![scale.min, scale.max, scale.step].every(Number.isFinite) || values.length < 2 || values.length > 11) {
    toast('评分区间不合法：需满足 min < max、step > 0，档位数 2–11', 'error');
    renderQuestions();
    return;
  }
  question.scale = scale;
  ensureLegend(question);
  renderQuestions();
  markDirty();
});

els.questions.addEventListener('click', (event) => {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  const question = findQuestion(button);
  if (!question) return;
  const act = button.dataset.act;

  if (act === 'delete') {
    state.questions = state.questions.filter((item) => item.id !== question.id);
    renderQuestions();
    markDirty();
    return;
  }
  if (act === 'duplicate') {
    if (state.questions.length >= 12) {
      toast('最多 12 个问题', 'error');
      return;
    }
    const clone = deepClone(question);
    clone.id = uid('q');
    if (clone.options) clone.options = clone.options.map((option) => ({ ...option, id: uid('o') }));
    const index = state.questions.indexOf(question);
    state.questions.splice(index + 1, 0, clone);
    renderQuestions();
    markDirty();
    return;
  }
  if (act === 'add-option') {
    if (question.options.length >= 8) return;
    question.options.push({ id: uid('o'), label: `选项 ${String.fromCharCode(65 + question.options.length)}` });
    renderQuestions();
    markDirty();
    return;
  }
  if (act === 'remove-option') {
    if (question.options.length <= 2) return;
    const row = button.closest('[data-option]');
    question.options = question.options.filter((option) => option.id !== row?.dataset.option);
    renderQuestions();
    markDirty();
  }
});

els.engineSelect.addEventListener('change', () => {
  state.engine = els.engineSelect.value;
  renderEngineNote();
  markDirty();
});

els.threshold.addEventListener('input', () => {
  state.threshold = Number(els.threshold.value) / 100;
  syncThresholdUI();
  updateRoutingUI();
});

els.run.addEventListener('click', runDecision);

els.export.addEventListener('click', exportRun);

els.history.addEventListener('click', (event) => {
  const button = event.target.closest('[data-history]');
  if (button) restoreHistory(Number(button.dataset.history));
});

els.clearHistory.addEventListener('click', () => {
  if (!state.history.length) return;
  state.history = [];
  persistHistory();
  renderHistory();
  toast('运行记录已清空');
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    runDecision();
  }
});

/* ---------- 初始化 ---------- */

async function init() {
  loadHistory();
  renderHistory();
  syncThresholdUI();
  updateStateCount();

  try {
    const [presetsResponse, healthResponse] = await Promise.all([
      fetch('/api/presets'),
      fetch('/api/health'),
    ]);
    const presetsData = await presetsResponse.json();
    state.presets = presetsData.presets || [];
    state.health = await healthResponse.json();
  } catch {
    toast('无法读取服务端配置，仍可使用本地编辑功能', 'error');
  }

  renderPresets();
  renderEngineNote();
  renderHistory();

  if (state.presets.length) {
    const initial = state.presets[0];
    state.activePreset = initial.id;
    state.stateText = initial.state;
    state.questions = deepClone(initial.questions);
    els.stateInput.value = state.stateText;
    updateStateCount();
    renderPresets();
  }

  renderQuestions();
  renderResults();
  renderResultMeta();
}

init();
