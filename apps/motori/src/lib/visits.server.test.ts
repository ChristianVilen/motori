import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countVisit } from "./visits.server";

const CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

let lastIp = 0;

interface Options {
	ip?: string;
	headers?: Record<string, string>;
	method?: string;
	status?: number;
	contentType?: string;
	admin?: boolean;
}

/** A page request from a browser that nobody has seen before, unless the test gives an ip. */
function open(path: string, options: Options = {}) {
	lastIp++;
	return countVisit({
		request: new Request(`https://motori.fi${path}`, {
			method: options.method ?? "GET",
			headers: {
				"user-agent": CHROME,
				"sec-fetch-dest": "document",
				"x-forwarded-for": options.ip ?? `10.0.${lastIp >> 8}.${lastIp & 255}`,
				...options.headers,
			},
		}),
		status: options.status ?? 200,
		contentType: options.contentType ?? "text/html; charset=utf-8",
		isAdmin: async () => options.admin ?? false,
	});
}

beforeEach(() => {
	vi.useFakeTimers({ now: new Date("2026-06-10T09:00:00Z") });
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe("countVisit", () => {
	it("counts a page that a new visitor opens from another site", async () => {
		expect(
			await open("/varusteet?q=kypara", { headers: { referer: "https://www.example.com/a?b" } }),
		).toEqual({ newVisitor: true, source: "example.com", page: "/varusteet", campaign: null });
		expect(await open("/")).toMatchObject({ source: "direct", page: "/" });
	});

	it("does not count a move inside Motori", async () => {
		expect(await open("/", { headers: { referer: "https://motori.fi/varusteet" } })).toBeNull();
	});

	it("does not count a bot", async () => {
		const googlebot = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
		expect(await open("/", { headers: { "user-agent": googlebot } })).toBeNull();
		expect(await open("/", { headers: { "user-agent": "" } })).toBeNull();
	});

	it("does not count an admin", async () => {
		expect(await open("/", { admin: true })).toBeNull();
	});

	it.each<[string, string, Options]>([
		["a post", "/", { method: "POST" }],
		["a page that does not exist", "/ei-ole", { status: 404 }],
		["a file", "/sitemap.xml", { contentType: "application/xml" }],
		["a request from a script", "/", { headers: { "sec-fetch-dest": "empty" } }],
		["a page that the browser loads in advance", "/", { headers: { "sec-purpose": "prefetch" } }],
		["an old prefetch header", "/", { headers: { purpose: "prefetch" } }],
		["an admin page", "/admin/users", {}],
		["an api path", "/api/unsubscribe", {}],
	])("does not count %s", async (_name, path, options) => {
		expect(await open(path, options)).toBeNull();
	});

	it("counts the same visitor again only after 30 minutes without a visit", async () => {
		const ip = "192.0.2.1";
		expect(await open("/", { ip })).toMatchObject({ newVisitor: true });
		vi.advanceTimersByTime(29 * 60_000);
		expect(await open("/", { ip })).toBeNull();
		vi.advanceTimersByTime(29 * 60_000);
		expect(await open("/varusteet", { ip })).toBeNull();
		vi.advanceTimersByTime(30 * 60_000);
		expect(await open("/", { ip })).toMatchObject({ newVisitor: false });
		expect(await open("/", { ip, headers: { "user-agent": `${CHROME} Edg/143.0` } })).toMatchObject(
			{ newVisitor: true },
		);
	});

	it("forgets every visitor and takes a new salt when the day changes in Finland", async () => {
		const salts = vi.spyOn(crypto, "getRandomValues");
		const ip = "192.0.2.2";
		vi.setSystemTime(new Date("2026-06-15T20:50:00Z"));
		expect(await open("/", { ip })).toMatchObject({ newVisitor: true });
		vi.setSystemTime(new Date("2026-06-15T20:59:59Z"));
		expect(await open("/", { ip })).toBeNull();
		expect(salts).toHaveBeenCalledTimes(1);

		vi.setSystemTime(new Date("2026-06-15T21:00:00Z"));
		expect(await open("/", { ip })).toMatchObject({ newVisitor: true });
		expect(salts).toHaveBeenCalledTimes(2);
		const [first, second] = salts.mock.results.map((result) => result.value);
		expect(first).not.toEqual(second);
	});

	it.each([
		["https://www.google.com/", "google"],
		["https://google.co.uk/search?q=x", "google"],
		["https://l.facebook.com/l.php", "facebook"],
		["https://lm.facebook.com/", "facebook"],
		["https://m.facebook.com/", "facebook"],
		["https://l.instagram.com/", "instagram"],
		["https://www.moottoripyora.org:8443/a", "moottoripyora.org"],
		["https://notfacebook.com/", "notfacebook.com"],
		["not an address", "direct"],
	])("names the source of %s %s", async (referer, source) => {
		expect(await open("/", { headers: { referer } })).toMatchObject({ source });
	});

	it("reads the source and the campaign from a campaign link", async () => {
		const referer = "https://example.com/";
		expect(
			await open("/?utm_source=Facebook.com&utm_medium=cpc&utm_campaign=Kevät 2027", {
				headers: { referer },
			}),
		).toMatchObject({ source: "facebook", page: "/", campaign: "facebook / cpc / Kevät 2027" });
		expect(await open("/?utm_campaign=kevat")).toMatchObject({
			source: "direct",
			campaign: "- / - / kevat",
		});
		expect(await open("/?utm_source=uutiskirje&utm_medium=email")).toMatchObject({
			source: "uutiskirje",
			campaign: null,
		});
		expect(await open("/?utm_source=%20", { headers: { referer } })).toMatchObject({
			source: "example.com",
		});
	});

	it("cleans and shortens values from outside", async () => {
		const visit = await open(`/?utm_source=%20a%00%0Ab%20&utm_campaign=${"ä".repeat(300)}`);
		expect(visit?.source).toBe("ab");
		expect(visit?.campaign).toBe(`ab / - / ${"ä".repeat(91)}`);
		const long = await open("/", { headers: { referer: `https://${"a.".repeat(100)}fi/` } });
		expect(long?.source).toHaveLength(100);
	});

	it("never keeps an email address from a link", async () => {
		for (const email of ["matti@example.com", "matti%40example.com", "matti%2540example.com"]) {
			const visit = await open(
				`/?utm_source=${email}&utm_medium=x ${email}&utm_campaign=${"a".repeat(95)}${email}`,
			);
			expect(visit).toMatchObject({ source: "direct", campaign: null });
			expect(
				await open(`/?utm_source=${email}&utm_medium=${email}&utm_campaign=kevat`),
			).toMatchObject({ source: "direct", campaign: "- / - / kevat" });
		}
	});

	it.each([
		["/omat/haut", "/omat/haut"],
		["/varusteet/", "/varusteet"],
		["/pyorat/myynti", "/pyorat/myynti"],
		["/pyorat/myynti/abc123/honda-cb500f-helsinki", "/pyorat/myynti/…"],
		["/profiili/7arnucUIRKBZpZ2f", "/profiili/…"],
		["/profiili/asetukset", "/profiili/asetukset"],
		["/viestit/11111111-1111-4111-8111-111111111111", "/viestit/…"],
		["/ilmoitukset/abc123/muokkaa", "/ilmoitukset/…"],
		["/kirjaudu/salainen-tunnus", "other"],
		["/uusi-sivu/matti@example.com", "other"],
	])("groups the page %s as %s", async (path, page) => {
		expect(await open(path)).toMatchObject({ page });
	});
});
