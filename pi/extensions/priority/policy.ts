export type PriorityModel = {
	provider?: string;
	api?: string;
	id?: string;
};

export function requestPriorityTier(
	payload: unknown,
	model: PriorityModel | undefined,
	usingOAuth: boolean,
): Record<string, unknown> | undefined {
	if (!model || model.provider !== "openai-codex") return undefined;
	if (model.api !== "openai-codex-responses") return undefined;
	if (!usingOAuth) return undefined;
	if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return undefined;

	const body = payload as Record<string, unknown>;
	if (typeof model.id !== "string" || body.model !== model.id) return undefined;
	if (Object.hasOwn(body, "service_tier")) return undefined;
	return { ...body, service_tier: "priority" };
}
