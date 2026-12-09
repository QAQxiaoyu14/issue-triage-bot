import type { AnalysisProvider, Config } from '../types';
import { createRulesProvider } from './rules';
import { createLLMProvider, LLM_PRESETS } from './llm';

export { createRulesProvider, createLLMProvider, LLM_PRESETS };
export type { LLMPresetName, LLMPreset } from './llm';

export function createProvider(
  config: Config,
  env: NodeJS.ProcessEnv = process.env,
): AnalysisProvider {
  if (config.provider === 'rules') return createRulesProvider(config);
  return createLLMProvider(config.provider, config, env);
}
