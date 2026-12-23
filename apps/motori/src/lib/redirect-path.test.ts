import { describe, expect, it } from "vitest";
import { redirectPath } from "./redirect-path";

describe("redirectPath", () => {
	it.each(["/", "/pyorat/myynti/abc/honda-helsinki", "/varusteet?q=a&city=Turku", "/a//b"])(
		"accepts the app path %j",
		(value) => {
			expect(redirectPath(value)).toBe(value);
		},
	);

	it.each([
		"https://evil.example",
		"javascript:alert(1)",
		"//evil.example",
		"/\\evil.example",
		"/\t/evil.example",
		"/\n\\evil.example",
		" /omat",
		"omat",
		"",
		undefined,
		42,
		["/omat"],
	])("rejects %j", (value) => {
		expect(redirectPath(value)).toBeUndefined();
	});
});
