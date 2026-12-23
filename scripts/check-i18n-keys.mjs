#!/usr/bin/env node
/**
 * Report unused i18n keys, and keys that are in only one of fi and en.
 * Exits with code 1 if it finds any.
 *
 * Usage:
 *   node scripts/check-i18n-keys.mjs
 *
 * It reads the source as text, so check each reported key before you remove it.
 */

import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");

// Node imports the resource files, and they use the app's "~/" alias.
registerHooks({
	resolve(specifier, context, nextResolve) {
		const file = specifier.startsWith("~/")
			? pathToFileURL(join(ROOT, "apps/motori/src", `${specifier.slice(2)}.ts`)).href
			: specifier;
		return nextResolve(file, context);
	},
});

const RESOURCES_DIR = join(ROOT, "apps/motori/src/lib/i18n/resources");
// The server package throws error codes that are keys of the errors namespace.
const SOURCE_DIRS = ["apps/motori/src", "packages/server/src"].map((dir) => join(ROOT, dir));

// validators.ts reads fiCommon.validation[key] for any key, so it says nothing about use.
const IGNORE_DIRECT_READS = "lib/validators.ts";

const namespaces = readdirSync(join(RESOURCES_DIR, "fi")).map((file) => file.replace(".ts", ""));

function flattenKeys(obj, prefix = "") {
	return Object.entries(obj).flatMap(([name, value]) => {
		const path = prefix ? `${prefix}.${name}` : name;
		return typeof value === "object" ? flattenKeys(value, path) : [path];
	});
}

async function loadKeys(lang, ns) {
	const resource = await import(join(RESOURCES_DIR, lang, `${ns}.ts`));
	return flattenKeys(resource.default);
}

const sources = SOURCE_DIRS.flatMap((dir) =>
	readdirSync(dir, { recursive: true })
		.filter((file) => /\.tsx?$/.test(file) && !/\.(test|gen)\.|i18n\/resources\//.test(file))
		.map((file) => ({ file, text: readFileSync(join(dir, file), "utf-8") })),
);

/** The namespaces a file names. A file that names none can hand its keys to any of them. */
function namespacesIn(text) {
	const found = new Set();
	const calls = text.matchAll(/(?:useTranslation\(|TFunction<|getFixedT\()([^)>]*)/g);
	for (const [, args] of calls) {
		const named = namespaces.filter((ns) => args.includes(`"${ns}"`));
		for (const ns of named.length > 0 ? named : ["common"]) {
			found.add(ns);
		}
	}
	if (text.includes("getEmailT")) {
		found.add("email");
	}
	return found.size > 0 ? found : new Set(namespaces);
}

const literals = new Map(namespaces.map((ns) => [ns, new Set()]));
const patterns = [];
const directReads = [];

for (const { file, text } of sources) {
	const own = namespacesIn(text).add("errors");

	for (const [, , literal] of text.matchAll(/(["'`])([\w.:-]+)\1/g)) {
		const [prefix, rest] = literal.split(":");
		if (rest !== undefined) {
			literals.get(prefix)?.add(rest);
			continue;
		}
		for (const ns of own) {
			literals.get(ns).add(literal);
		}
	}

	for (const [, template] of text.matchAll(/\bt[A-Z]?\w*\(\s*`([^`]*\$\{[^`]*)`/g)) {
		const [prefix, rest] = template.includes(":") ? template.split(":") : [null, template];
		const parts = rest.split(/\$\{[^}]*\}/);
		if (parts.join("").includes(".")) {
			const escaped = parts.map((part) => part.replaceAll(".", "\\."));
			patterns.push({
				namespaces: prefix ? new Set([prefix]) : own,
				regex: new RegExp(`^${escaped.join("[^.]+")}$`),
			});
		}
	}

	if (file === IGNORE_DIRECT_READS) {
		continue;
	}
	// For example `fiContract.sections[group]`, which uses everything under `sections`.
	const imports = text.matchAll(/import (\w+) from "[^"]*i18n\/resources\/\w+\/(\w+)"/g);
	for (const [, name, ns] of imports) {
		for (const [, path] of text.matchAll(new RegExp(`\\b${name}((?:\\.\\w+)+)`, "g"))) {
			directReads.push({ ns, path: path.slice(1) });
		}
	}
}

function isUsed(ns, key) {
	const base = key.replace(/_(zero|one|two|few|many|other)$/, "");
	return (
		literals.get(ns).has(base) ||
		patterns.some((p) => p.namespaces.has(ns) && p.regex.test(base)) ||
		directReads.some((r) => r.ns === ns && (key === r.path || key.startsWith(`${r.path}.`)))
	);
}

const problems = [];

for (const ns of namespaces) {
	const fi = await loadKeys("fi", ns);
	const en = await loadKeys("en", ns);
	for (const key of fi.filter((k) => !en.includes(k))) {
		problems.push(`only in fi: ${ns}:${key}`);
	}
	for (const key of en.filter((k) => !fi.includes(k))) {
		problems.push(`only in en: ${ns}:${key}`);
	}
	for (const key of new Set([...fi, ...en])) {
		if (!isUsed(ns, key)) {
			problems.push(`unused: ${ns}:${key}`);
		}
	}
}

if (problems.length === 0) {
	console.log("✓ All i18n keys are used and are in both fi and en.");
} else {
	console.log(problems.join("\n"));
	console.log(`\n${problems.length} problem(s).`);
	process.exitCode = 1;
}
