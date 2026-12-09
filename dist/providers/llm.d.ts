import { type AnalysisDraft, type AnalysisProvider, type Config, type ProviderName } from '../types';
export type LLMPresetName = Exclude<ProviderName, 'rules'>;
export interface LLMPreset {
    baseUrl: string;
    defaultModel: string;
    /** Empty means no API key is needed (Ollama). */
    apiKeyEnv: string;
}
/**
 * All four backends speak the OpenAI-compatible chat completions protocol,
 * so one transport covers them. Override model/baseUrl/apiKeyEnv in config.
 */
export declare const LLM_PRESETS: Record<LLMPresetName, LLMPreset>;
/** Parse and validate the model's JSON. Invalid output => null => rules fallback. */
export declare function parseDraft(content: string): AnalysisDraft | null;
export declare function createLLMProvider(name: LLMPresetName, config: Config, env?: NodeJS.ProcessEnv): AnalysisProvider;
//# sourceMappingURL=llm.d.ts.map