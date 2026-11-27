import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export const SECURITY_POLICY_VERSION = "1.1.0";

export type SecurityAction = "allow" | "confirm" | "block";

export type SecurityDecision = {
	action: SecurityAction;
	rule: string;
	reason: string;
};

const ALLOW: SecurityDecision = {
	action: "allow",
	rule: "allow",
	reason: "No security rule matched",
};

const SAFE_ENV_FILES = new Set([".env.example", ".env.sample", ".env.template"]);
const PRIVATE_KEY_FILES = new Set(["id_dsa", "id_ecdsa", "id_ed25519", "id_rsa"]);

const BASH_CONFIRM_RULES: Array<{ rule: string; reason: string; pattern: RegExp }> = [
	{
		rule: "recursive-delete",
		reason: "Recursive filesystem deletion requires confirmation",
		pattern: /(?:^|[;&|\n]\s*)rm\b[^\n;&|]*(?:--recursive\b|-[a-z]*r[a-z]*\b)/i,
	},
	{
		rule: "privilege-escalation",
		reason: "Privilege escalation requires confirmation",
		pattern: /(?:^|[;&|\n]\s*)sudo\b/i,
	},
	{
		rule: "permission-change",
		reason: "Filesystem permission or ownership changes require confirmation",
		pattern: /(?:^|[;&|\n]\s*)(?:chmod|chown)\b/i,
	},
	{
		rule: "destructive-git",
		reason: "Destructive Git history or working-tree changes require confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)git\b[^\n;&|]*(?:\breset\s+--hard\b|\bclean\s+(?:--force\b|-[a-z]*f[a-z]*\b)|\bbranch\s+-D\b)/i,
	},
	{
		rule: "git-remote-write",
		reason: "Git remote writes require confirmation",
		pattern: /(?:^|[;&|\n]\s*)git\b[^\n;&|]*\bpush\b/i,
	},
	{
		rule: "github-remote-write",
		reason: "GitHub remote writes require confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)gh\s+(?:pr\s+(?:close|create|edit|merge|reopen)|issue\s+(?:close|create|delete|edit|reopen)|release\s+(?:create|delete|edit|upload)|api\b[^\n;&|]*(?:--method|-X)\s*(?:POST|PUT|PATCH|DELETE))\b/i,
	},
	{
		rule: "package-publish",
		reason: "Package or container publishing requires confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)(?:(?:npm|pnpm|yarn)\s+publish|docker\s+push|cargo\s+publish|twine\s+upload)\b/i,
	},
	{
		rule: "infrastructure-change",
		reason: "Infrastructure or deployment changes require confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)(?:terraform\s+(?:apply|destroy|import)|pulumi\s+(?:up|destroy)|kubectl\s+(?:apply|create|delete|patch|replace|scale)|helm\s+(?:install|uninstall|upgrade))\b/i,
	},
	{
		rule: "mutating-http-request",
		reason: "Mutating HTTP requests require confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)curl\b[^\n]*(?:-X\s*(?:POST|PUT|PATCH|DELETE)\b|--request\s+(?:POST|PUT|PATCH|DELETE)\b|--data(?:-ascii|-binary|-raw|-urlencode)?\b|-d\b|--upload-file\b|-T\b)/i,
	},
	{
		rule: "remote-installer",
		reason: "Piping downloaded content into a shell requires confirmation",
		pattern: /(?:^|[;&|\n]\s*)(?:curl|wget)\b[^\n|]*\|\s*(?:ba|z|fi)?sh\b/i,
	},
	{
		rule: "destructive-database",
		reason: "Destructive database statements require confirmation",
		pattern:
			/(?:^|[;&|\n]\s*)(?:mariadb|mysql|psql|sqlite3|sqlcmd)\b[^\n;&|]*\b(?:drop\s+(?:database|schema|table)|truncate\s+(?:table\s+)?|delete\s+from)\b/i,
	},
	{
		rule: "system-power",
		reason: "System shutdown or reboot requires confirmation",
		pattern: /(?:^|[;&|\n]\s*)(?:halt|reboot|shutdown)\b/i,
	},
];

const SENSITIVE_SHELL_PATHS = [
	"~/.ssh",
	"$home/.ssh",
	"/.ssh/",
	".ssh/",
	"~/.gnupg",
	"$home/.gnupg",
	"/.gnupg/",
	".gnupg/",
	".pi/agent/auth.json",
	".aws/credentials",
	".config/gh/hosts.yml",
	".docker/config.json",
	".git-credentials",
	".kube/config",
	".netrc",
	".npmrc",
	".pypirc",
];

function decision(action: SecurityAction, rule: string, reason: string): SecurityDecision {
	return { action, rule, reason };
}

function expandHome(path: string, home: string): string {
	const normalized = path.startsWith("@") ? path.slice(1) : path;
	if (normalized === "~" || normalized === "$HOME") return home;
	if (normalized.startsWith("~/")) return join(home, normalized.slice(2));
	if (normalized.startsWith("$HOME/")) return join(home, normalized.slice(6));
	return normalized;
}

export async function canonicalizeToolPath(
	path: string,
	cwd: string,
	home = homedir(),
): Promise<string> {
	const expanded = expandHome(path, home);
	const absolute = isAbsolute(expanded) ? resolve(expanded) : resolve(cwd, expanded);
	const missingSegments: string[] = [];
	let cursor = absolute;

	while (true) {
		try {
			const canonicalBase = await realpath(cursor);
			return resolve(canonicalBase, ...missingSegments);
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== "ENOENT" && code !== "ENOTDIR") throw error;

			const parent = dirname(cursor);
			if (parent === cursor) return absolute;
			missingSegments.unshift(basename(cursor));
			cursor = parent;
		}
	}
}

export function isInsidePath(path: string, root: string): boolean {
	const pathDifference = relative(root, path);
	return pathDifference === "" || (!pathDifference.startsWith(`..${sep}`) && pathDifference !== "..");
}

function isEnvFile(path: string): boolean {
	const fileName = basename(path).toLowerCase();
	return fileName.startsWith(".env") && !SAFE_ENV_FILES.has(fileName);
}

function sensitivePathReason(path: string, home: string): string | undefined {
	const lowerPath = path.toLowerCase();
	const lowerHome = home.toLowerCase();
	const protectedRoots = [join(lowerHome, ".ssh"), join(lowerHome, ".gnupg")];
	if (protectedRoots.some((root) => isInsidePath(lowerPath, root))) {
		return "SSH or GPG credential directory";
	}

	const protectedFiles = [
		join(lowerHome, ".pi", "agent", "auth.json"),
		join(lowerHome, ".aws", "credentials"),
		join(lowerHome, ".config", "gh", "hosts.yml"),
		join(lowerHome, ".docker", "config.json"),
		join(lowerHome, ".git-credentials"),
		join(lowerHome, ".kube", "config"),
		join(lowerHome, ".netrc"),
		join(lowerHome, ".npmrc"),
		join(lowerHome, ".pypirc"),
	];
	if (protectedFiles.includes(lowerPath)) return "credential file";
	if (isEnvFile(lowerPath)) return "environment secret file";
	if (PRIVATE_KEY_FILES.has(basename(lowerPath))) return "private key file";
	return undefined;
}

export function classifyPathOperation(
	toolName: "read" | "write" | "edit",
	canonicalPath: string,
	canonicalCwd: string,
	home = homedir(),
	allowedWriteRoots: readonly string[] = [],
): SecurityDecision {
	const sensitiveReason = sensitivePathReason(canonicalPath, home);
	if (sensitiveReason) {
		return decision("block", "protected-credential-path", `Access to this ${sensitiveReason} is blocked`);
	}

	const pathSegments = canonicalPath.toLowerCase().split(sep);
	if ((toolName === "write" || toolName === "edit") && pathSegments.includes(".git")) {
		return decision("block", "protected-git-internals", "Direct writes to Git internals are blocked");
	}

	const isWrite = toolName === "write" || toolName === "edit";
	const isInsideAllowedRoot = allowedWriteRoots.some((root) => isInsidePath(canonicalPath, root));
	if (isWrite && !isInsidePath(canonicalPath, canonicalCwd) && !isInsideAllowedRoot) {
		return decision("confirm", "write-outside-workspace", "Writing outside the current workspace requires confirmation");
	}

	return ALLOW;
}

function containsSensitiveShellPath(command: string): boolean {
	const lowerCommand = command.toLowerCase();
	if (SENSITIVE_SHELL_PATHS.some((path) => lowerCommand.includes(path))) return true;

	const envPathPattern = /(?:^|[\s"'=])([^\s"';&|]*\.env(?:\.[a-z0-9_-]+)?)(?=$|[\s"';&|])/gi;
	for (const match of command.matchAll(envPathPattern)) {
		if (!SAFE_ENV_FILES.has(basename(match[1]).toLowerCase())) return true;
	}
	return false;
}

export function classifyBashCommand(command: string): SecurityDecision {
	if (containsSensitiveShellPath(command)) {
		return decision("block", "protected-credential-shell-access", "Shell access to credential paths is blocked");
	}

	for (const candidate of BASH_CONFIRM_RULES) {
		if (candidate.pattern.test(command)) {
			return decision("confirm", candidate.rule, candidate.reason);
		}
	}
	return ALLOW;
}

export function classifyExternalTool(toolName: string): SecurityDecision {
	if (/(?:^|[_-])(?:deploy|order|payment|publish|release|trade|transfer)(?:$|[_-])/i.test(toolName)) {
		return decision("confirm", "external-side-effect-tool", "A potentially external side-effect tool requires confirmation");
	}
	return ALLOW;
}

export function redactCommand(command: string, maxLength = 500): string {
	const redacted = command
		.replace(/(bearer\s+)[a-z0-9._~+\/-]+/gi, "$1<redacted>")
		.replace(
			/((?:api[_-]?key|password|secret|token)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s]+)/gi,
			"$1<redacted>",
		);
	return redacted.length <= maxLength ? redacted : `${redacted.slice(0, maxLength)}…`;
}
