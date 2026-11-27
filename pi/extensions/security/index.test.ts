import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import securityExtension from "./index.ts";

type Handler = (event: any, ctx: any) => Promise<any> | any;

function createMockPi() {
	const handlers = new Map<string, Handler>();
	const commands = new Map<string, any>();
	const emitted: Array<{ name: string; data: unknown }> = [];
	const pi = {
		on(name: string, handler: Handler) {
			handlers.set(name, handler);
		},
		registerCommand(name: string, command: any) {
			commands.set(name, command);
		},
		events: {
			emit(name: string, data: unknown) {
				emitted.push({ name, data });
			},
		},
	};
	securityExtension(pi as never);
	return { handlers, commands, emitted };
}

test("registers security commands and the tool gate", () => {
	const { handlers, commands } = createMockPi();
	assert.ok(commands.has("security-status"));
	assert.ok(commands.has("security-allow-write-root"));
	assert.ok(commands.has("security-revoke-write-root"));
	assert.ok(handlers.has("tool_call"));
});

test("fails closed when a dangerous command needs confirmation without UI", async () => {
	const { handlers } = createMockPi();
	const result = await handlers.get("tool_call")!(
		{ toolName: "bash", input: { command: "git push origin main" } },
		{ cwd: process.cwd(), mode: "print", hasUI: false },
	);
	assert.equal(result.block, true);
	assert.match(result.reason, /only in interactive TUI mode/);
});

test("fails closed in RPC mode even when dialog UI is available", async () => {
	const { handlers, emitted } = createMockPi();
	let prompted = false;
	const result = await handlers.get("tool_call")!(
		{ toolName: "bash", input: { command: "git push origin main" } },
		{
			cwd: process.cwd(),
			mode: "rpc",
			hasUI: true,
			ui: {
				confirm: async () => {
					prompted = true;
					return true;
				},
				notify: () => undefined,
			},
		},
	);
	assert.equal(result.block, true);
	assert.match(result.reason, /only in interactive TUI mode/);
	assert.equal(prompted, false);
	assert.deepEqual(emitted, []);
});

test("allows an interactive TUI confirmation and reports blocked state to Herdr", async () => {
	const { handlers, emitted } = createMockPi();
	const result = await handlers.get("tool_call")!(
		{ toolName: "bash", input: { command: "git push origin main" } },
		{
			cwd: process.cwd(),
			mode: "tui",
			hasUI: true,
			ui: {
				confirm: async () => true,
				notify: () => undefined,
			},
		},
	);
	assert.equal(result, undefined);
	assert.deepEqual(
		emitted.map((event) => event.data),
		[
			{ active: true, label: "security confirmation" },
			{ active: false, label: "security confirmation" },
		],
	);
});

test("allows and revokes an exact session write root", async () => {
	const root = await mkdtemp(join(tmpdir(), "pi-security-grant-"));
	try {
		const cwd = join(root, "workspace");
		const externalRoot = join(root, "external-project");
		await mkdir(cwd);
		await mkdir(externalRoot);

		const { handlers, commands } = createMockPi();
		const notifications: string[] = [];
		const ctx = {
			cwd,
			mode: "tui",
			hasUI: true,
			ui: {
				confirm: async () => {
					throw new Error("granted writes must not prompt");
				},
				notify: (message: string) => notifications.push(message),
			},
		};

		await commands.get("security-allow-write-root").handler(externalRoot, ctx);
		const allowed = await handlers.get("tool_call")!(
			{ toolName: "write", input: { path: join(externalRoot, "report.md") } },
			ctx,
		);
		assert.equal(allowed, undefined);

		await commands.get("security-status").handler("", ctx);
		assert.ok(notifications.some((message) => message.includes(externalRoot)));

		await commands.get("security-revoke-write-root").handler(externalRoot, ctx);
		const rejected = await handlers.get("tool_call")!(
			{ toolName: "write", input: { path: join(externalRoot, "report.md") } },
			{
				...ctx,
				ui: { ...ctx.ui, confirm: async () => false },
			},
		);
		assert.equal(rejected.block, true);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("refuses non-interactive and home-wide write roots", async () => {
	const root = await mkdtemp(join(tmpdir(), "pi-security-refuse-grant-"));
	try {
		const cwd = join(root, "workspace");
		const externalRoot = join(root, "external-project");
		await mkdir(cwd);
		await mkdir(externalRoot);

		const { handlers, commands } = createMockPi();
		const notify = () => undefined;
		await commands.get("security-allow-write-root").handler(externalRoot, {
			cwd,
			mode: "rpc",
			hasUI: true,
			ui: { notify },
		});
		await commands.get("security-allow-write-root").handler(homedir(), {
			cwd,
			mode: "tui",
			hasUI: true,
			ui: { notify },
		});

		for (const path of [join(externalRoot, "report.md"), join(homedir(), "notes.md")]) {
			const result = await handlers.get("tool_call")!(
				{ toolName: "write", input: { path } },
				{
					cwd,
					mode: "tui",
					hasUI: true,
					ui: { notify, confirm: async () => false },
				},
			);
			assert.equal(result.block, true);
		}
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("blocks a tool call rejected through interactive TUI confirmation", async () => {
	const { handlers, emitted } = createMockPi();
	const result = await handlers.get("tool_call")!(
		{ toolName: "bash", input: { command: "git push origin main" } },
		{
			cwd: process.cwd(),
			mode: "tui",
			hasUI: true,
			ui: {
				confirm: async () => false,
				notify: () => undefined,
			},
		},
	);
	assert.equal(result.block, true);
	assert.deepEqual(
		emitted.map((event) => event.data),
		[
			{ active: true, label: "security confirmation" },
			{ active: false, label: "security confirmation" },
		],
	);
});

test("blocks protected paths without prompting", async () => {
	const { handlers } = createMockPi();
	let prompted = false;
	const result = await handlers.get("tool_call")!(
		{ toolName: "read", input: { path: "~/.pi/agent/auth.json" } },
		{
			cwd: process.cwd(),
			mode: "tui",
			hasUI: true,
			ui: {
				confirm: async () => {
					prompted = true;
					return true;
				},
				notify: () => undefined,
			},
		},
	);
	assert.equal(result.block, true);
	assert.equal(prompted, false);
});
