# JEV 决策试验台

一个 JEV（TypeSafe AI 的 System One 决策模型）风格的通用试验台：填入一段上下文，配置 **Noul / Choice / Score** 三类判断，直接得到概率、置信度与自动化分流建议，而不是一段生成式文本。

- **零运行时依赖**：使用 Node 内置 `http`，不需要 `npm install` 即可启动
- **三引擎**：TypeSafe Jev 官方接口、DeepSeek Flash（OpenAI 兼容 LLM）、本地启发式离线兜底；上游失败自动降级
- **完整演示能力**：场景预设、可视化问题编辑器、阈值分流、运行历史、JSON 导出、移动端适配
- **可插拔**：引擎在 `src/engines/` 下按统一接口实现，新增引擎不影响前端

> 本项目不是 TypeSafe 官方产品，与 TypeSafe AI 无隶属关系。本地启发式引擎是规则引擎；DeepSeek 返回的概率由通用大模型生成，两者都未做统计校准，仅用于演示，不可直接用于生产决策。

## 快速开始

要求 Node.js >= 20.12。

```bash
node server.js
# 打开 http://127.0.0.1:5178
```

首次打开会自动载入「客服工单分诊」预设，点击「运行决策」或按 `Ctrl + Enter` 查看结果。

> 启动时会读取 `.env`，且 `.env` 中的配置会覆盖系统同名环境变量，避免机器上遗留的旧 Key 静默生效。

## 接入真实 Jev

```bash
cp .env.example .env
# 编辑 .env，填入 TYPESAFE_API_KEY
node server.js
```

- 接口：`POST https://api.typesafe.ai/v1/systemone`，`Authorization: Bearer <key>`
- 默认策略 `DECISION_ENGINE=auto`：按 TypeSafe → LLM → 本地启发式的可用性选择；外部调用失败时自动降级，并在界面标注「已降级」
- 引擎选择：顶部下拉框可强制使用 `DeepSeek Flash`、`本地启发式` 或 `TypeSafe Jev`

**联调提示**：适配器按官方文档的 `state` + `questions` 结构以及 Noul/Choice/Score 字段实现，并对 `results` / `questions` / `answers` / `choices` 等响应形态做了兼容解析；由于开发环境没有 TypeSafe Key，尚未完成线上联调。接入真实 Key 后，建议先请求 `GET /api/health` 确认已识别，再用一个判断题核对返回字段。

## 接入 DeepSeek / 任意 OpenAI 兼容模型

```bash
# .env
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-flash
LLM_REASONING_EFFORT=low   # DeepSeek Flash 支持 low / high / max；其他服务可留空
```

- 适配器按 OpenAI Chat Completions 协议实现：系统提示要求模型只输出 JSON（Noul 概率、Choice 概率分布、Score 档位分布），服务端再校验、归一化并做阈值分流
- 已验证 `deepseek-flash` 能返回上述结构；`reasoning_effort=low` 时三题样例单次约 2–4 秒，高档更慢
- 通用 LLM 给出的概率未做统计校准，界面会标注「未校准 · LLM」，不要直接用于高风险自动决策
- 上下文会发送到 `LLM_BASE_URL` 指向的服务，注意数据合规
- 换成通义、Kimi、OpenRouter 或本地 Ollama，只需改 `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` 三项

## 三种原语

| 原语 | 问什么 | 返回 |
| --- | --- | --- |
| **Noul** | 一个陈述是否成立 | `probability`（0–1）、`verdict`、`confidence` |
| **Choice** | 从固定选项选一个 | 选中项、每个选项的概率、`confidence` |
| **Score** | 按量表打分 | 分值、各档位概率、档位说明、`confidence` |

一次请求可混合多个问题，服务端逐题评估。

## 阈值分流规则

顶部「自动决策阈值」默认 `0.80`，滑动阈值只影响展示与分流，不会重新请求模型：

- **Noul**：`p >= 阈值` 或 `p <= 1 - 阈值` → 自动决策，否则人工复核
- **Choice**：最高选项概率 `>= 阈值` → 自动决策
- **Score**：置信度（最高档位概率）`>= 阈值` → 自动决策

## API

### `POST /api/decide`

```json
{
  "state": "设备温度 95 度，超过阈值 80 度，已报警。",
  "engine": "auto",
  "threshold": 0.8,
  "questions": [
    { "id": "q1", "type": "noul", "prompt": "该设备存在过热风险" },
    { "id": "q2", "type": "choice", "prompt": "推荐处置动作",
      "options": [{ "id": "alert", "label": "告警" }, { "id": "ignore", "label": "忽略" }] },
    { "id": "q3", "type": "score", "prompt": "风险等级",
      "scale": { "min": 0, "max": 4, "step": 1, "legend": ["低", "较低", "中等", "较高", "高"] } }
  ]
}
```

返回（节选）：

```json
{
  "ok": true,
  "engine": "heuristic",
  "calibrated": false,
  "fellBack": false,
  "latencyMs": 1,
  "threshold": 0.8,
  "results": [
    {
      "questionId": "q1",
      "type": "noul",
      "prompt": "该设备存在过热风险",
      "noul": { "probability": 0.9, "verdict": "true" },
      "confidence": 0.82,
      "routing": "auto",
      "explain": "词面覆盖 68%，情境线索 +1.00"
    }
  ]
}
```

其他端点：

- `GET /api/health`：引擎可用性（不返回 Key）
- `GET /api/presets`：内置场景预设

校验失败返回 `400 { ok:false, error, details }`；外部引擎（TypeSafe / LLM）调用失败时不会直接报错，而是返回本地结果并带 `fellBack: true` 与 `fallbackReason`。`engine` 可取 `auto` / `heuristic` / `typesafe` / `llm`。

## 本地引擎如何工作

`src/engines/heuristic.js` 是一个确定性规则引擎：

1. 中文按字与双字切分、英文按词切分，并过滤停用词
2. 计算问题/选项与上下文之间的词面覆盖
3. 结合正负线索词（异常、超标、投诉…）调整 Noul 概率
4. Choice 用覆盖度打分后做 softmax；Score 用强度线索定位分布中心并输出各档概率
5. 用输入内容哈希生成固定抖动，保证同一输入得到同一结果

它不理解语义，只适合离线演示。真实业务判断请接入 TypeSafe Jev 或替换为自训练模型。

## 项目结构

```
JEV/
├── server.js                 # 零依赖 HTTP 服务、静态资源、路由
├── src/
│   ├── normalize.js          # 请求校验、结果归一化、阈值分流
│   ├── presets.js            # 三个演示场景
│   └── engines/
│       ├── index.js          # 引擎选择与自动降级
│       ├── heuristic.js      # 本地启发式引擎
│       ├── llm.js            # OpenAI 兼容 LLM 适配器（DeepSeek）
│       └── typesafe.js       # TypeSafe Jev 适配器
├── public/                   # 单页前端（无构建步骤）
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── tests/smoke.spec.js       # Playwright 冒烟测试
├── playwright.config.js
└── .env.example
```

## 测试

测试依赖 Playwright，并复用本机 Edge（`channel: msedge`）；应用本身仍为零依赖。测试会强制切到本地启发式引擎，不依赖网络或 API Key。

```bash
npm install
npm test
```

覆盖：三种原语出结果、评分条渲染、阈值切换分流、JSON 导出、HTML 转义（XSS）、选项校验、删空问题、390px 视口无横向溢出与控制台错误。

## 已知边界

- 本地引擎不具语义理解能力，概率未校准
- DeepSeek 等通用 LLM 的概率是模型主观输出，未做统计校准，不等同于 Jev 的校准概率
- TypeSafe 适配器尚未用真实 Key 联调
- 运行历史保存在浏览器 `localStorage`，最多 10 条；若上下文含敏感数据，请及时清空记录
- 默认仅监听 `127.0.0.1`；服务无鉴权，若要暴露到局域网请自行加访问控制
