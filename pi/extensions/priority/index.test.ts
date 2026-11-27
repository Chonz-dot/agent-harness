import assert from "node:assert/strict";
import test from "node:test";
import priorityExtension from "./index.ts";
import { requestPriorityTier } from "./policy.ts";

const codexModel = {
	provider: "openai-codex",
	api: "openai-codex-responses",
	id: "future-codex-model",
};

test("requests Priority for any matching Codex OAuth responses model", () => {
	const payload = { model: codexModel.id, input: "public input" };
	assert.deepEqual(requestPriorityTier(payload, codexModel, true), {
		...payload,
		service_tier: "priority",
	});
	assert.equal("service_tier" in payload, false);
});

test("leaves ineligible and explicitly tiered requests unchanged", () => {
	assert.equal(
		requestPriorityTier({ model: codexModel.id, service_tier: "default" }, codexModel, true),
		undefined,
	);
	assert.equal(requestPriorityTier({ model: codexModel.id }, codexModel, false), undefined);
	assert.equal(
		requestPriorityTier(
			{ model: codexModel.id },
			{ ...codexModel, provider: "openai" },
			true,
		),
		undefined,
	);
	assert.equal(
		requestPriorityTier({ model: "different-model" }, codexModel, true),
		undefined,
	);
});

test("registers a default-off session-scoped priority command", async () => {
	const handlers = new Map<string, (event: any, ctx: any) => any>();
	const commands = new Map<string, any>();
	const pi = {
		on(name: string, handler: (event: any, ctx: any) => any) {
			handlers.set(name, handler);
		},
		registerCommand(name: string, command: any) {
			commands.set(name, command);
		},
	};
	priorityExtension(pi as never);

	const notifications: string[] = [];
	const statuses: Array<string | undefined> = [];
	const ctx = {
		hasUI: true,
		sessionManager: {},
		model: codexModel,
		modelRegistry: { isUsingOAuth: () => true },
		ui: {
			notify: (message: string) => notifications.push(message),
			setStatus: (_name: string, value: string | undefined) => statuses.push(value),
		},
	};
	const event = { payload: { model: codexModel.id } };

	handlers.get("session_start")!({}, ctx);
	assert.equal(handlers.get("before_provider_request")!(event, ctx), undefined);

	await commands.get("priority").handler("on", ctx);
	assert.equal(
		handlers.get("before_provider_request")!(event, ctx).service_tier,
		"priority",
	);
	assert.ok(statuses.includes("priority:requested"));
	await commands.get("priority").handler("status", ctx);
	assert.match(notifications.at(-1) ?? "", /1 eligible request/);

	const replacementCtx = { ...ctx, sessionManager: {} };
	handlers.get("session_start")!({}, replacementCtx);
	assert.equal(
		handlers.get("before_provider_request")!(event, replacementCtx),
		undefined,
	);
});
