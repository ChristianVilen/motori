import type { EmailPayload } from "@motori/server/email";
import { wrapEmail } from "@motori/server/email-wrapper";
import { defaultStringifySearch } from "@tanstack/react-router";
import { categoryBrowsePath, categoryDetailPath } from "~/lib/category-routes";
import { SITE_URL } from "~/lib/constants";
import type { ListingCategory, SavedSearch } from "~/lib/db/schema";
import { getEmailT } from "~/lib/i18n/email";
import { formatEur } from "~/lib/i18n/format";
import { escapeHtml } from "~/lib/notifications";
import { savedSearchLabel } from "~/lib/saved-search-label";
import { computeCategorySlug } from "~/lib/slug";
import { unsubscribeUrls } from "~/lib/unsubscribe.server";
import type { SavedSearchParams } from "~/lib/validators";

export interface AlertListing {
	id: string;
	short_id: string;
	category: ListingCategory;
	title: string;
	city: string;
	price: number | null;
	makeSlug: string | null;
	modelName: string | null;
	photo?: string;
}

export interface AlertSection {
	category: SavedSearch["category"];
	params: SavedSearchParams;
	/** The newest listings, at most as many as the email shows. */
	listings: AlertListing[];
	total: number;
}

const INK = "#15181a";
const MUTED = "#5a605d";

function listingUrl(l: AlertListing) {
	const slug = computeCategorySlug(l.category, l.title, l.makeSlug, l.modelName, l.city);
	return `${SITE_URL}${categoryDetailPath(l.category, l.short_id, slug)}`;
}

function listingRow(l: AlertListing, price: string) {
	const url = escapeHtml(listingUrl(l));
	const photo = l.photo
		? `<a href="${url}"><img src="${escapeHtml(new URL(l.photo, SITE_URL).href)}" alt="" width="96" style="display:block;width:96px;height:96px;object-fit:cover;border-radius:8px"></a>`
		: `<div style="width:96px;height:96px;background:#eeede7;border-radius:8px"></div>`;
	return `<tr>
		<td width="96" valign="top" style="width:96px;padding:0 0 16px">${photo}</td>
		<td valign="top" style="padding:0 0 16px 16px;line-height:1.4">
			<div style="font-size:17px;font-weight:700">${escapeHtml(price)}</div>
			<div><a href="${url}" style="color:${INK};text-decoration:underline">${escapeHtml(l.title)}</a></div>
			<div style="font-size:13px;color:${MUTED}">${escapeHtml(l.city)}</div>
		</td>
	</tr>`;
}

export function savedSearchAlertEmail(args: {
	to: string;
	userId: string;
	language: "fi" | "en";
	sections: AlertSection[];
	total: number;
	makes: { slug: string; name: string }[];
}): EmailPayload {
	const { language, total: count } = args;
	const t = getEmailT(language);
	const manageUrl = `${SITE_URL}/omat/haut`;
	const unsubscribe = unsubscribeUrls(args.userId);

	const sections = args.sections.map((section) => {
		const { category, params } = section;
		const label = savedSearchLabel(
			category,
			params,
			args.makes,
			category === "all"
				? t("listings:browse.categoryChips.all")
				: t(`listings:form.categories.${category}`),
		);
		const query = defaultStringifySearch({ ...params, sort: "newest" });
		const showAll = t("searchAlert.showAll");
		const showAllUrl =
			section.total > section.listings.length
				? `${SITE_URL}${categoryBrowsePath(category)}${query}`
				: null;
		const listings = section.listings.map((l) => ({
			...l,
			formattedPrice: formatEur(l.price ?? 0, language),
		}));
		return {
			html: `
				<h2 style="margin:32px 0 16px;font-size:18px;line-height:1.3">${escapeHtml(label)}</h2>
				<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
					${listings.map((l) => listingRow(l, l.formattedPrice)).join("")}
				</table>
				${showAllUrl ? `<p style="margin:0"><a href="${escapeHtml(showAllUrl)}" style="color:${INK};font-weight:700">${showAll}</a></p>` : ""}`,
			text: [
				label,
				...listings.map((l) => `- ${l.title}, ${l.formattedPrice}, ${l.city}\n  ${listingUrl(l)}`),
				...(showAllUrl ? [`${showAll}: ${showAllUrl}`] : []),
			].join("\n"),
		};
	});

	const footerLink = `color:${MUTED};text-decoration:underline`;
	return {
		to: args.to,
		subject: t("searchAlert.subject", { count }),
		// The body holds the unsubscribe token.
		sensitive: true,
		headers: {
			"List-Unsubscribe": `<${unsubscribe.oneClick}>`,
			"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
		},
		html: wrapEmail(
			`<p style="margin:0">${t("searchAlert.intro", { count })}</p>
			${sections.map((s) => s.html).join("")}
			<div style="margin-top:32px;border-top:1px solid #e3e1da;padding-top:16px;font-size:13px;color:${MUTED}">
				<p style="margin:0 0 12px">${t("searchAlert.reason")}</p>
				<p style="margin:0 0 12px"><a href="${manageUrl}" style="${footerLink}">${t("searchAlert.manage")}</a></p>
				<p style="margin:0"><a href="${unsubscribe.page}" style="${footerLink}">${t("searchAlert.unsubscribe")}</a></p>
			</div>`,
			language,
		),
		text: [
			t("searchAlert.intro", { count }),
			...sections.map((s) => s.text),
			`${t("searchAlert.reason")}\n${t("searchAlert.manage")}: ${manageUrl}\n${t("searchAlert.unsubscribe")}: ${unsubscribe.page}`,
		].join("\n\n"),
	};
}
