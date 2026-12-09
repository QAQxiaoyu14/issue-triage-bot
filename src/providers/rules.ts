import type { AnalysisProvider, Config, ProviderOutcome } from '../types';
import { classifyByRules } from '../classify';
import { prioritizeByRules } from '../priority';

/** Fully offline provider. Never needs an API key or a network connection. */
export function createRulesProvider(config: Config): AnalysisProvider {
  return {
    name: 'rules',
    async analyze({ title, body }): Promise<ProviderOutcome> {
      const classification = classifyByRules(title, body, config);
      const priority = prioritizeByRules(title, body, classification.type, config);
      return {
        ok: true,
        draft: {
          type: classification.type,
          priority: priority.level,
          confidence: classification.confidence,
          typeReason: classification.reason,
          priorityReason: priority.reason,
        },
      };
    },
  };
}
