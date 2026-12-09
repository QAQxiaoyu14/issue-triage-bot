"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LLM_PRESETS = exports.createLLMProvider = exports.createRulesProvider = void 0;
exports.createProvider = createProvider;
const rules_1 = require("./rules");
Object.defineProperty(exports, "createRulesProvider", { enumerable: true, get: function () { return rules_1.createRulesProvider; } });
const llm_1 = require("./llm");
Object.defineProperty(exports, "createLLMProvider", { enumerable: true, get: function () { return llm_1.createLLMProvider; } });
Object.defineProperty(exports, "LLM_PRESETS", { enumerable: true, get: function () { return llm_1.LLM_PRESETS; } });
function createProvider(config, env = process.env) {
    if (config.provider === 'rules')
        return (0, rules_1.createRulesProvider)(config);
    return (0, llm_1.createLLMProvider)(config.provider, config, env);
}
//# sourceMappingURL=index.js.map