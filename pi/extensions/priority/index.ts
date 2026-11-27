import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { requestPriorityTier } from "./policy.ts";

type PriorityState = {
	enabled: boolean;
	injections: number;
};

export default function priorityExtension(pi: ExtensionAPI) {
	const states = new WeakMap<object, PriorityState>();

	function stateFor(ctx: ExtensionContext): PriorityState {
		let state = states.get(ctx.sessionManager);
		if (!state) {
			state = { enabled: false, injections: 0 };
			states.set(ctx.sessionManager, state);
		}
		return state;
	}

	function renderStatus(ctx: ExtensionContext): void {
		if (!ctx.hasUI) return;
		ctx.ui.setStatus("priority", stateFor(ctx).enabled ? "priority:requested" : undefined);
	}

	pi.on("session_start", (_event, ctx) => {
		states.set(ctx.sessionManager, { enabled: false, injections: 0 });
		renderStatus(ctx);
	});

	pi.on("model_select", (_event, ctx) => renderStatus(ctx));

	pi.on("before_provider_request", (event, ctx) => {
		const state = stateFor(ctx);
		if (!state.enabled) return undefined;
		const payload = requestPriorityTier(
			event.payload,
			ctx.model,
			Boolean(ctx.model && ctx.modelRegistry.isUsingOAuth(ctx.model)),
		);
		if (payload) state.injections += 1;
		renderStatus(ctx);
		return payload;
	});

	pi.registerCommand("priority", {
		description: "Request OpenAI Codex Priority service tier for this session",
		handler: async (args, ctx) => {
			const state = stateFor(ctx);
			const action = args.trim().toLowerCase();
			if (!action || action === "status") {
				// Empty input is status-only so Priority is never enabled accidentally.
			} else if (action === "on") {
				state.enabled = true;
			} else if (action === "off") {
				state.enabled = false;
			} else {
				ctx.ui.notify("Usage: /priority [on|off|status]", "warning");
				return;
			}
			renderStatus(ctx);
			ctx.ui.notify(
				`Priority request mode is ${state.enabled ? "on" : "off"}; ` +
					`${state.injections} eligible request(s) injected. ` +
					"OpenAI controls delivery.",
				"info",
			);
		},
	});
}
