import { finalizeResults } from '../normalize.js';
import { decideHeuristic, heuristicEngine } from './heuristic.js';
import { decideLlm, llmStatus } from './llm.js';
import { decideTypeSafe, typesafeStatus } from './typesafe.js';

export class EngineError extends Error {
  constructor(message) {
    super(message);
    this.name = 'EngineError';
  }
}

export function engineStatus() {
  return {
    heuristic: { ...heuristicEngine, available: true },
    typesafe: typesafeStatus(),
    llm: llmStatus(),
    defaultStrategy: process.env.DECISION_ENGINE || 'auto',
  };
}

export async function decide({ state, questions, threshold, engine }) {
  const typesafe = typesafeStatus();
  const llm = llmStatus();
  const strategy = engine || process.env.DECISION_ENGINE || 'auto';
  const started = performance.now();

  let selected = strategy;
  if (strategy === 'auto') {
    if (typesafe.available) selected = 'typesafe';
    else if (llm.available) selected = 'llm';
    else selected = 'heuristic';
  }

  const finish = (outcome) => ({
    ...outcome,
    latencyMs: Math.round(performance.now() - started),
  });

  const runHeuristic = () => {
    const raw = decideHeuristic({ state, questions });
    return { results: finalizeResults(questions, raw, threshold) };
  };

  const fallback = (reason) => finish({
    engine: 'heuristic',
    calibrated: false,
    fellBack: true,
    fallbackReason: reason,
    ...runHeuristic(),
  });

  if (selected === 'typesafe') {
    if (!typesafe.available) {
      return fallback('未配置 TYPESAFE_API_KEY，已使用本地启发式引擎');
    }
    try {
      const raw = await decideTypeSafe({ state, questions });
      return finish({
        engine: 'typesafe',
        calibrated: true,
        fellBack: false,
        results: finalizeResults(questions, raw, threshold),
      });
    } catch (error) {
      return fallback(error.message);
    }
  }

  if (selected === 'llm') {
    if (!llm.available) {
      return fallback('未配置 LLM_API_KEY，已使用本地启发式引擎');
    }
    try {
      const raw = await decideLlm({ state, questions });
      return finish({
        engine: 'llm',
        calibrated: false,
        fellBack: false,
        results: finalizeResults(questions, raw, threshold),
      });
    } catch (error) {
      return fallback(error.message);
    }
  }

  try {
    return finish({ engine: 'heuristic', calibrated: false, fellBack: false, ...runHeuristic() });
  } catch (error) {
    throw new EngineError(error.message || '决策执行失败');
  }
}
