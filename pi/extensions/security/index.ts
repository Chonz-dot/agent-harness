import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	SECURITY_POLICY_VERSION,
	canonicalizeToolPath,
	classifyBashCommand,
	classifyExternalTool,
	classifyPathOperation,
	isInsidePath,
	redactCommand,
	type SecurityDecision,
} from "./policy.ts";

const PATH_TOOLS = new Set(["read", "write", "edit"]);

function blocked(decision: SecurityDecision) {
	return { block: true, reason: `${decision.reason} [${decision.rule}]` };
}

async function requestConfirmation(
	pi: ExtensionAPI,
	decision: SecurityDecision,
	details: string,
	ctx: ExtensionContext,
): Promise<{ block: true; reason: string } | undefined> {
	if (ctx.mode !== "tui" || !ctx.hasUI) {
		return blocked({
			...decision,
			reason: `${decision.reason}; confirmation is allowed only in interactive TUI mode`,
		});
	}

	pi.events.emit("herdr:blocked", { active: true, label: "security confirmation" });
	try {
		const confirmed = await ctx.ui.confirm(
			"Security confirmation",
			`${decision.reason}\n\n${details}\n\nAllow this tool call?`,
		);
		return confirmed ? undefined : blocked(decision);
	} finally {
		pi.events.emit("herdr:blocked", { active: false, label: "security confirmation" });
	}
}

export default function securityExtension(pi: ExtensionAPI) {
	const allowedWriteRoots = new Set<string>();

	function notifyGrantStatus(ctx: ExtensionContext) {
		const roots = [...allowedWriteRoots].sort();
		const details = roots.length === 0 ? "No session write roots" : `Session write roots:\n${roots.join("\n")}`;
		ctx.ui.notify(`Security policy ${SECURITY_POLICY_VERSION} is active\n${details}`, "info");
	}

	async function resolveGrantRoot(args: string, ctx: ExtensionContext): Promise<string | undefined> {
		if (ctx.mode !== "tui" || !ctx.hasUI) {
			ctx.ui.notify("Session write roots can only be changed in interactive TUI mode", "warning");
			return undefined;
		}

		const rawPath = args.trim().replace(/^(["'])(.*)\1$/, "$2");
		if (!rawPath) {
			ctx.ui.notify("Provide one directory path", "warning");
			return undefined;
		}

		const home = homedir();
		const canonicalCwd = await canonicalizeToolPath(ctx.cwd, ctx.cwd, home);
		const canonicalRoot = await canonicalizeToolPath(rawPath, canonicalCwd, home);
		const rootStat = await stat(canonicalRoot).catch(() => undefined);
		if (!rootStat?.isDirectory()) {
			ctx.ui.notify(`Write root must be an existing directory: ${canonicalRoot}`, "warning");
			return undefined;
		}

		if (isInsidePath(home, canonicalRoot)) {
			ctx.ui.notify("Refusing a write root that contains the entire home directory", "warning");
			return undefined;
		}

		const rootDecision = classifyPathOperation("write", canonicalRoot, canonicalCwd, home);
		if (rootDecision.action === "block") {
			ctx.ui.notify(`${rootDecision.reason} [${rootDecision.rule}]`, "warning");
			return undefined;
		}
		return canonicalRoot;
	}

	pi.registerCommand("security-status", {
		description: "Show the active Pi security policy and session write roots",
		handler: async (_args, ctx) => notifyGrantStatus(ctx),
	});

	pi.registerCommand("security-allow-write-root", {
		description: "Allow write/edit within one directory for this runtime",
		handler: async (args, ctx) => {
			const root = await resolveGrantRoot(args, ctx);
			if (!root) return;
			allowedWriteRoots.add(root);
			ctx.ui.notify(`Session write root allowed: ${root}`, "info");
		},
	});

	pi.registerCommand("security-revoke-write-root", {
		description: "Revoke a session write/edit directory",
		handler: async (args, ctx) => {
			if (ctx.mode !== "tui" || !ctx.hasUI) {
				ctx.ui.notify("Session write roots can only be changed in interactive TUI mode", "warning");
				return;
			}
			const rawPath = args.trim().replace(/^(["'])(.*)\1$/, "$2");
			if (!rawPath) {
				ctx.ui.notify("Provide one directory path", "warning");
				return;
			}
			const home = homedir();
			const canonicalCwd = await canonicalizeToolPath(ctx.cwd, ctx.cwd, home);
			const root = await canonicalizeToolPath(rawPath, canonicalCwd, home);
			if (!allowedWriteRoots.delete(root)) {
				ctx.ui.notify(`Session write root was not allowed: ${root}`, "warning");
				return;
			}
			ctx.ui.notify(`Session write root revoked: ${root}`, "info");
		},
	});

	pi.on("tool_call", async (event, ctx) => {
		let securityDecision: SecurityDecision;
		let confirmationDetails = `Tool: ${event.toolName}`;

		if (event.toolName === "bash") {
			const command = (event.input as { command?: unknown } | undefined)?.command;
			if (typeof command !== "string") {
				return {
					block: true,
					reason: "Bash command is missing or invalid [invalid-bash-input]",
				};
			}
			securityDecision = classifyBashCommand(command);
			confirmationDetails = `Tool: bash\nCommand: ${redactCommand(command)}`;
		} else if (PATH_TOOLS.has(event.toolName)) {
			const path = (event.input as { path?: unknown } | undefined)?.path;
			if (typeof path !== "string") {
				return {
					block: true,
					reason: `${event.toolName} path is missing or invalid [invalid-path-input]`,
				};
			}

			const home = homedir();
			const canonicalCwd = await canonicalizeToolPath(ctx.cwd, ctx.cwd, home);
			const canonicalPath = await canonicalizeToolPath(path, canonicalCwd, home);
			securityDecision = classifyPathOperation(
				event.toolName as "read" | "write" | "edit",
				canonicalPath,
				canonicalCwd,
				home,
				[...allowedWriteRoots],
			);
			confirmationDetails = `Tool: ${event.toolName}\nPath: ${canonicalPath}`;
		} else {
			securityDecision = classifyExternalTool(event.toolName);
		}

		if (securityDecision.action === "allow") return undefined;
		if (securityDecision.action === "block") {
			if (ctx.hasUI) ctx.ui.notify(securityDecision.reason, "warning");
			return blocked(securityDecision);
		}
		return requestConfirmation(pi, securityDecision, confirmationDetails, ctx);
	});
}
