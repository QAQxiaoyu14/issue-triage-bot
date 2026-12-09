import { type Config, type ProviderName } from './types';
/** Full, runnable defaults. `config.default.yml` is kept in sync by a unit test. */
export declare const DEFAULT_CONFIG: Config;
export declare class ConfigError extends Error {
    constructor(message: string);
}
export interface ConfigOverrides {
    provider?: ProviderName;
    model?: string;
    baseUrl?: string;
    apiKeyEnv?: string;
    windowDays?: number;
    threshold?: number;
}
/** Validate an unknown value and return a fully typed, independent Config. */
export declare function validateConfig(raw: unknown): Config;
/** Deep-merge a partial user config onto defaults, rejecting unknown keys. */
export declare function mergeConfig(patch: unknown, base?: Config): Config;
/** Parse YAML (JSON is valid YAML too) into a validated Config. */
export declare function parseConfig(source: string): Config;
export declare function applyOverrides(config: Config, overrides: ConfigOverrides): Config;
export declare function loadConfig(filePath?: string, overrides?: ConfigOverrides): Promise<Config>;
//# sourceMappingURL=config.d.ts.map