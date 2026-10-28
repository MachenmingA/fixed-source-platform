function readConfig() {
  return {
    apiKey: (process.env.TYPESAFE_API_KEY || '').trim(),
    baseUrl: (process.env.TYPESAFE_BASE_URL || 'https://api.typesafe.ai/v1/systemone').replace(/\/+$/, ''),
    timeoutMs: Number(process.env.TYPESAFE_TIMEOUT_MS || 20000),
  };
}

export function typesafeStatus() {
  const { apiKey, baseUrl } = readConfig();
  return {
    id: 'typesafe',
    label: 'TypeSafe Jev',
    available: Boolean(apiKey),
    calibrated: true,
    baseUrl,
    description: 'TypeSafe 官方 System One 接口，返回校准概率；响应字段按官方文档做防御式解析。',
  };
}

function buildPayload({ state, questions }) {
  return {
    state,
    questions: questions.map((question) => {
      const entry = { id: question.id, type: question.type, instruction: question.prompt };
      if (question.type === 'choice') {
        entry.criteria = Object.fromEntries(question.options.map((option) => [option.id, option.label]));
      }
      if (question.type === 'score') {
        entry.scale = {
          min: question.scale.min,
          max: question.scale.max,
          step: question.scale.step,
        };
        entry.legend = question.legend;
      }
      return entry;
    }),
  };
}

function pickContainer(payload) {
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.questions)) return payload.questions;
  if (Array.isArray(payload.answers)) return payload.answers;
  if (payload.answers && typeof payload.answers === 'object') return payload.answers;
  if (payload.choices && typeof payload.choices === 'object') return payload.choices;
  return null;
}

export function extractPerQuestion(payload, questions) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('TypeSafe 返回内容不是 JSON 对象');
  }

  const container = pickContainer(payload);
  const byId = {};

  if (Array.isArray(container)) {
    container.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') return;
      const id = entry.id ?? entry.questionId ?? entry.question_id ?? questions[index]?.id;
      if (id) byId[id] = entry;
    });
  } else if (container && typeof container === 'object') {
    for (const question of questions) {
      const entry = container[question.id];
      if (entry && typeof entry === 'object') byId[question.id] = entry;
    }
  }

  if (!Object.keys(byId).length && questions.length === 1) {
    const direct = ['noul', 'choice', 'score', 'probabilities', 'confidence'].some((key) => key in payload);
    if (direct) byId[questions[0].id] = payload;
  }

  const missing = questions.filter((question) => !byId[question.id]).map((question) => question.id);
  if (missing.length) {
    throw new Error(`TypeSafe 响应缺少问题结果：${missing.join(', ')}`);
  }
  return byId;
}

export async function decideTypeSafe({ state, questions }) {
  const { apiKey, baseUrl, timeoutMs } = readConfig();
  if (!apiKey) {
    throw new Error('未配置 TYPESAFE_API_KEY');
  }

  let response;
  try {
    response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildPayload({ state, questions })),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new Error(`TypeSafe 请求超时（${timeoutMs}ms）`);
    }
    throw new Error(`TypeSafe 网络请求失败：${error.message}`);
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`TypeSafe 返回 HTTP ${response.status}：${text.slice(0, 300)}`);
  }

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`TypeSafe 返回非 JSON 内容：${text.slice(0, 200)}`);
  }

  return extractPerQuestion(payload, questions);
}
