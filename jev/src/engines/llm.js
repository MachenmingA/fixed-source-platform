function readConfig() {
  return {
    apiKey: (process.env.LLM_API_KEY || '').trim(),
    baseUrl: (process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
    model: (process.env.LLM_MODEL || 'deepseek-flash').trim(),
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 45000),
    maxTokens: Number(process.env.LLM_MAX_TOKENS || 4000),
    reasoningEffort: (process.env.LLM_REASONING_EFFORT || '').trim(),
  };
}

function friendlyLabel(model) {
  const lower = model.toLowerCase();
  if (lower.includes('flash')) return 'DeepSeek Flash';
  if (lower.includes('pro')) return 'DeepSeek Pro';
  return model;
}

export function llmStatus() {
  const { apiKey, baseUrl, model } = readConfig();
  return {
    id: 'llm',
    label: friendlyLabel(model),
    available: Boolean(apiKey),
    calibrated: false,
    baseUrl,
    model,
    description: '通过 OpenAI 兼容接口调用通用大模型生成结构化概率；概率未经统计校准。',
  };
}

const SYSTEM_PROMPT = `你是 JEV 风格的决策模型。你只做有界判断，不生成解释。
只返回一个 JSON 对象，不要 Markdown 代码块，不要多余文字。
输出格式：
- Noul 题：{"<id>":{"probability":0到1,"confidence":0到1}}
- Choice 题：{"<id>":{"choice":"<选项id>","probabilities":{"<选项id>":概率},"confidence":0到1}}
- Score 题：{"<id>":{"score":数值,"probabilities":{"<档位值>":概率},"confidence":0到1}}
所有题目的 id 都必须出现。Choice 与 Score 的 probabilities 之和必须为 1。判断必须基于 state 中的证据，不要编造事实。`;

function buildMessages({ state, questions }) {
  const payload = {
    state,
    questions: questions.map((question) => {
      const entry = { id: question.id, type: question.type, prompt: question.prompt };
      if (question.type === 'choice') entry.options = question.options;
      if (question.type === 'score') {
        entry.scale = question.scale;
        entry.legend = question.legend;
      }
      return entry;
    }),
  };
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(payload) },
  ];
}

function parseContent(content) {
  const text = Array.isArray(content)
    ? content.map((part) => (typeof part === 'string' ? part : part?.text || '')).join('')
    : String(content || '');
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // 落到统一错误
      }
    }
    throw new Error('LLM 返回内容不是合法 JSON');
  }
}

function validateShape(payload, questions) {
  let container = payload;
  if (!questions.some((question) => question.id in payload) && payload.results && typeof payload.results === 'object') {
    container = payload.results;
  }
  const map = {};
  for (const question of questions) {
    const entry = container[question.id];
    if (!entry || typeof entry !== 'object') {
      throw new Error(`LLM 响应缺少问题 ${question.id} 的结果`);
    }
    map[question.id] = entry;
  }
  return map;
}

export async function decideLlm({ state, questions }) {
  const { apiKey, baseUrl, model, timeoutMs, maxTokens, reasoningEffort } = readConfig();
  if (!apiKey) throw new Error('未配置 LLM_API_KEY');

  const body = {
    model,
    temperature: 0,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
    messages: buildMessages({ state, questions }),
  };
  if (reasoningEffort) body.reasoning_effort = reasoningEffort;

  let response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new Error(`LLM 请求超时（${timeoutMs}ms）`);
    }
    throw new Error(`LLM 网络请求失败：${error.message}`);
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`LLM 返回 HTTP ${response.status}：${text.slice(0, 300)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('LLM 接口返回非 JSON 内容');
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('LLM 响应缺少 choices[0].message.content');
  return validateShape(parseContent(content), questions);
}
