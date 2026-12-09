"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRulesProvider = createRulesProvider;
const classify_1 = require("../classify");
const priority_1 = require("../priority");
/** Fully offline provider. Never needs an API key or a network connection. */
function createRulesProvider(config) {
    return {
        name: 'rules',
        async analyze({ title, body }) {
            const classification = (0, classify_1.classifyByRules)(title, body, config);
            const priority = (0, priority_1.prioritizeByRules)(title, body, classification.type, config);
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
//# sourceMappingURL=rules.js.map