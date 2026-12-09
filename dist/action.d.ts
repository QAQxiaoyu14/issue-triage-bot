interface ActionContext {
    eventName: string;
    payload: Record<string, unknown>;
    owner: string;
    repo: string;
}
/**
 * Read the standard GitHub Actions event context directly. This avoids pulling
 * in an HTTP client just to parse GITHUB_EVENT_PATH, and keeps the action's
 * runtime dependency surface small.
 */
export declare function readActionContext(): ActionContext;
export declare function run(): Promise<void>;
export {};
//# sourceMappingURL=action.d.ts.map