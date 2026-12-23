import { createHash } from "node:crypto";
import { getClientIp } from "@motori/server/rate-limit";
import { getSessionCookie } from "better-auth/cookies";
import { isBotRequest, saveVisit } from "~/lib/statistics.server";
import type { FileRoutesByTo } from "~/routeTree.gen";

export interface Visit {
	newVisitor: boolean;
	source: string;
	page: string;
	campaign: string | null;
}

interface PageRequest {
	request: Request;
	status: number;
	contentType: string | null;
	isAdmin: () => Promise<boolean>;
}

type PagePath = Exclude<
	keyof FileRoutesByTo,
	`/admin${string}` | `/api/${string}` | "/sitemap.xml"
>;

// The type makes a new route a type error here until it is added. Until then it counts as "other".
const PAGES: Record<PagePath, true> = {
	"/": true,
	"/ilmoitukset": true,
	"/ilmoitukset/$listingId/$slug": true,
	"/ilmoitukset/$listingId/muokkaa": true,
	"/ilmoitukset/uusi": true,
	"/kauppakirja": true,
	"/kayttoehdot": true,
	"/kirjaudu": true,
	"/lopeta-sahkopostit": true,
	"/omat": true,
	"/omat/haut": true,
	"/omat/suosikit": true,
	"/profiili/$userId": true,
	"/profiili/asetukset": true,
	"/pyorat/myynti": true,
	"/pyorat/myynti/$listingId/$slug": true,
	"/rekisteroidy": true,
	"/taydenna-profiili": true,
	"/tietosuoja": true,
	"/tori": true,
	"/tori/$itemId/$slug": true,
	"/turvallinen-kauppa": true,
	"/unohdin-salasanan": true,
	"/vahvista-sahkoposti": true,
	"/vaihda-salasana": true,
	"/varaosat": true,
	"/varaosat/$listingId/$slug": true,
	"/varusteet": true,
	"/varusteet/$listingId/$slug": true,
	"/viestit": true,
	"/viestit/$conversationId": true,
};

/** "/profiili/$userId" becomes "/profiili/", so no id is ever stored. */
const GROUPS = Object.keys(PAGES).flatMap((path) =>
	path.includes("$") ? [path.slice(0, path.indexOf("$"))] : [],
);

function pageOf(pathname: string) {
	const path = pathname.replace(/(.)\/+$/, "$1");
	if (!path.includes("$") && Object.hasOwn(PAGES, path)) {
		return path;
	}
	const group = GROUPS.find((prefix) => path.startsWith(prefix));
	return group ? `${group}…` : "other";
}

const VALUE_MAX_LENGTH = 100;

const shorten = (value: string) => [...value].slice(0, VALUE_MAX_LENGTH).join("");

/** Returns null for an empty value and for one with an email address in it. */
function linkValue(url: URL, name: string) {
	const value = (url.searchParams.get(name) ?? "").replace(/\p{C}/gu, "").trim();
	return value && !/@|%40/i.test(value) ? value : null;
}

const SOURCE_NAMES: [RegExp, string][] = [
	[/^google(\.[a-z]{2,3}){1,2}$/, "google"],
	[/^((m|l|lm)\.)?facebook\.com$/, "facebook"],
	[/^(l\.)?instagram\.com$/, "instagram"],
];

function sourceName(value: string) {
	const host = value.toLowerCase().replace(/^www\./, "");
	return SOURCE_NAMES.find(([pattern]) => pattern.test(host))?.[1] ?? host;
}

function sourceOf(url: URL, referrer: string) {
	const utmSource = linkValue(url, "utm_source");
	if (utmSource) {
		return shorten(sourceName(utmSource));
	}
	const host = URL.canParse(referrer) ? new URL(referrer).hostname : "";
	return shorten(sourceName(host)) || "direct";
}

function campaignOf(url: URL) {
	const campaign = linkValue(url, "utm_campaign");
	if (!campaign) {
		return null;
	}
	const source = linkValue(url, "utm_source");
	const medium = linkValue(url, "utm_medium");
	return shorten(`${source ? sourceName(source) : "-"} / ${medium ?? "-"} / ${campaign}`);
}

const REPEAT_MS = 30 * 60_000;
const VISITORS_MAX = 50_000;
const finnishDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" });

// Only in this process, and only for one day. Never log or store a hash, an IP or a user agent.
const visitors = new Map<string, number>();
let salt = new Uint8Array();
let saltDay = "";

function forgetYesterday() {
	const day = finnishDay.format(new Date());
	if (day !== saltDay) {
		visitors.clear();
		salt = crypto.getRandomValues(new Uint8Array(32));
		saltDay = day;
	}
}

/** Returns null when the same visitor was here a moment ago. */
function rememberVisitor(request: Request) {
	const visitor = createHash("sha256")
		.update(salt)
		.update(`${getClientIp(request)}\n${request.headers.get("user-agent")}`)
		.digest("base64");
	const lastSeen = visitors.get(visitor);
	if (lastSeen === undefined && visitors.size >= VISITORS_MAX) {
		return null;
	}
	const now = Date.now();
	visitors.set(visitor, now);
	if (lastSeen !== undefined && now - lastSeen < REPEAT_MS) {
		return null;
	}
	return { isNew: lastSeen === undefined };
}

function isPageFromOutside({ request, status, contentType }: PageRequest, url: URL) {
	const { headers } = request;
	const purpose = `${headers.get("sec-purpose")} ${headers.get("purpose")}`;
	const referrer = headers.get("referer") ?? "";
	return (
		request.method === "GET" &&
		status === 200 &&
		!!contentType?.startsWith("text/html") &&
		headers.get("sec-fetch-dest") === "document" &&
		!purpose.includes("prefetch") &&
		!/^\/(admin|api)(\/|$)/.test(url.pathname) &&
		!(URL.canParse(referrer) && new URL(referrer).host === url.host)
	);
}

/** Returns what to count for a page request, or null when it is not a visit. */
export async function countVisit(pageRequest: PageRequest): Promise<Visit | null> {
	forgetYesterday();
	const { request } = pageRequest;
	const url = new URL(request.url);
	if (!isPageFromOutside(pageRequest, url) || isBotRequest(request)) {
		return null;
	}
	const visitor = rememberVisitor(request);
	if (!visitor || (await pageRequest.isAdmin())) {
		return null;
	}
	return {
		newVisitor: visitor.isNew,
		source: sourceOf(url, request.headers.get("referer") ?? ""),
		page: pageOf(url.pathname),
		campaign: campaignOf(url),
	};
}

async function isAdminRequest({ headers }: Request) {
	if (!getSessionCookie(headers)) {
		return false;
	}
	const { auth } = await import("~/lib/auth");
	const { isAdmin } = await import("~/lib/admin");
	const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });
	return isAdmin(session?.user);
}

export async function recordVisit(page: Omit<PageRequest, "isAdmin">) {
	const visit = await countVisit({ ...page, isAdmin: () => isAdminRequest(page.request) });
	if (visit) {
		await saveVisit(visit);
	}
}
