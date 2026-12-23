/** Returns the value only if it is a path inside the app. */
export function redirectPath(value: unknown): string | undefined {
	// Browsers read "\" as "/" and ignore tabs and newlines, so "/\t\evil.example" is another host.
	return typeof value === "string" && /^\/(?![\t\n\r]*[\\/])/.test(value) ? value : undefined;
}
