import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
	canonicalizeToolPath,
	classifyBashCommand,
	classifyExternalTool,
	classifyPathOperation,
	redactCommand,
} from "./policy.ts";

test("blocks credential paths while allowing example environment files", () => {
	const home = "/tmp/security-home";
	const cwd = "/tmp/security-home/work/project";

	assert.equal(classifyPathOperation("read", `${cwd}/.env`, cwd, home).action, "block");
	assert.equal(classifyPathOperation("write", `${cwd}/.env.local`, cwd, home).action, "block");
	assert.equal(classifyPathOperation("read", `${cwd}/.env.example`, cwd, home).action, "allow");
	assert.equal(classifyPathOperation("read", `${home}/.pi/agent/auth.json`, cwd, home).action, "block");
	assert.equal(classifyPathOperation("read", `${home}/.ssh/id_ed25519`, cwd, home).action, "block");
});

test("blocks Git internals and confirms writes outside the workspace", () => {
	const home = "/tmp/security-home";
	const cwd = "/tmp/security-home/work/project";

	assert.equal(classifyPathOperation("edit", `${cwd}/.git/config`, cwd, home).action, "block");
	assert.equal(classifyPathOperation("write", "/tmp/report.md", cwd, home).action, "confirm");
	assert.equal(classifyPathOperation("read", "/tmp/report.md", cwd, home).action, "allow");
	assert.equal(classifyPathOperation("write", `${cwd}/src/report.ts`, cwd, home).action, "allow");
});

test("allows writes within a session root without weakening protected paths", () => {
	const home = "/tmp/security-home";
	const cwd = "/tmp/security-home/work/project";
	const allowedRoot = "/tmp/other-project";

	assert.equal(
		classifyPathOperation("write", `${allowedRoot}/src/report.ts`, cwd, home, [allowedRoot]).action,
		"allow",
	);
	assert.equal(
		classifyPathOperation("edit", "/tmp/not-allowed/report.ts", cwd, home, [allowedRoot]).action,
		"confirm",
	);
	assert.equal(
		classifyPathOperation("write", `${allowedRoot}/.git/config`, cwd, home, [allowedRoot]).action,
		"block",
	);
	assert.equal(
		classifyPathOperation("write", `${home}/.ssh/config`, cwd, home, [home]).action,
		"block",
	);
});

test("canonicalizes existing symlinks before applying path policy", async () => {
	const root = await mkdtemp(join(tmpdir(), "pi-security-"));
	try {
		const home = join(root, "home");
		const cwd = join(root, "workspace");
		await mkdir(join(home, ".ssh"), { recursive: true });
		await mkdir(cwd, { recursive: true });
		await symlink(join(home, ".ssh"), join(cwd, "credentials"));

		const canonicalCwd = await canonicalizeToolPath(cwd, cwd, home);
		const canonicalTarget = await canonicalizeToolPath("credentials/id_ed25519", cwd, home);
		assert.equal(classifyPathOperation("read", canonicalTarget, canonicalCwd, home).action, "block");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("classifies dangerous and external-write shell commands", () => {
	const confirmations = [
		"rm -rf build",
		"sudo launchctl kickstart system/example",
		"chmod 777 script.sh",
		"git reset --hard HEAD~1",
		"git clean -fdx",
		"git push origin main",
		"cd repo && git push origin main",
		"gh pr merge 42",
		"gh api repos/example/project/issues --method POST",
		"npm publish",
		"terraform apply",
		"curl -X POST https://example.test",
		"psql -c 'DROP TABLE users'",
	];
	for (const command of confirmations) {
		assert.equal(classifyBashCommand(command).action, "confirm", command);
	}

	assert.equal(classifyBashCommand("cat .env").action, "block");
	assert.equal(classifyBashCommand("cat ~/.npmrc").action, "block");
	assert.equal(classifyBashCommand("cat .env.example").action, "allow");
	assert.equal(classifyBashCommand("git status --short").action, "allow");
	assert.equal(classifyBashCommand("rg -n 'git push' docs").action, "allow");
	assert.equal(classifyBashCommand("terraform plan").action, "allow");
	assert.equal(classifyBashCommand("npm test").action, "allow");
});

test("confirms side-effect tool names without blocking ordinary tools", () => {
	assert.equal(classifyExternalTool("exchange_place_order").action, "confirm");
	assert.equal(classifyExternalTool("deploy-production").action, "confirm");
	assert.equal(classifyExternalTool("read_market_data").action, "allow");
});

test("redacts likely credentials and truncates command previews", () => {
	const preview = redactCommand("curl -H 'Authorization: Bearer demo' 'https://x' token=abc123", 80);
	assert.equal(preview.includes("Bearer demo"), false);
	assert.equal(preview.includes("abc123"), false);
	assert.ok(preview.length <= 81);
});
