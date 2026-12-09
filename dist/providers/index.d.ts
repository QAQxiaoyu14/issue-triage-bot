import type { AnalysisProvider, Config } from '../types';
import { createRulesProvider } from './rules';
import { createLLMProvider, LLM_PRESETS } from './llm';
export { createRulesProvider, createLLMProvider, LLM_PRESETS };
export type { LLMPresetName, LLMPreset } from './llm';
export declare function createProvider(config: Config, env?: NodeJS.ProcessEnv): AnalysisProvider;
//# sourceMappingURL=index.d.ts.map