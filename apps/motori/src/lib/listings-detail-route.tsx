// Factory for the category detail routes (sale, gear, part).
//
// The factory holds the duplicated server fn + loader + component + notFoundComponent.
// Each route file owns its createFileRoute path (the codegen reads the literal
// string) and supplies its head metadata.

import { type LinkProps, notFound, useLoaderData } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { ReactNode } from "react";
import { ListingDetailShell } from "~/components/listings/listing-detail-shell";
import type { ListingCategory } from "~/lib/db/schema";
import { useTranslation } from "~/lib/i18n";
import { getListingForDisplay, type ListingForDisplay, recordView } from "~/lib/listings-detail";
import { getSession } from "~/lib/session";
import { z } from "~/lib/zod";

type LoaderResult = ListingForDisplay & {
	session: { user: { id: string; email: string } } | null;
};

type HeadInput = LoaderResult;

interface DefineCategoryDetailRouteArgs {
	category: ListingCategory;
	backTo: LinkProps["to"];
	head: (loaderData: HeadInput | undefined) => Record<string, unknown>;
}

const categoryDetailInput = z.object({
	shortId: z.string().min(1).max(20),
	category: z.enum(["sale", "gear", "part"]),
});

const getCategoryListing = createServerFn({ method: "GET" })
	.validator((input: unknown) => categoryDetailInput.parse(input))
	.handler(async ({ data }) => {
		const session = await getSession();
		const result = await getListingForDisplay(data.shortId);
		if (!result || result.listing.category !== data.category) {
			return null;
		}

		const request = getRequest();
		const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
		recordView(data.shortId, session?.user.id, ip);

		return result;
	});

function CategoryDetail({ backTo }: { backTo: LinkProps["to"] }): ReactNode {
	const data = useLoaderData({ strict: false }) as LoaderResult;

	return <ListingDetailShell data={data} session={data.session} backTo={backTo} />;
}

function CategoryNotFound(): ReactNode {
	const { t } = useTranslation("listings");
	return (
		<div
			data-testid="listing-not-found"
			className="flex min-h-screen flex-col items-center justify-center gap-4"
		>
			<h1 className="font-heading text-2xl font-bold text-foreground">{t("detail.notFound")}</h1>
		</div>
	);
}

export function defineCategoryDetailRoute(args: DefineCategoryDetailRouteArgs) {
	const { category, backTo, head } = args;

	async function loader({ params }: { params: { listingId: string } }): Promise<LoaderResult> {
		const [result, session] = await Promise.all([
			getCategoryListing({ data: { shortId: params.listingId, category } }),
			getSession(),
		]);
		if (!result) {
			throw notFound();
		}
		return { ...result, session };
	}

	return {
		loader,
		head: (ctx: { loaderData?: LoaderResult }) => head(ctx.loaderData),
		component: () => <CategoryDetail backTo={backTo} />,
		notFoundComponent: CategoryNotFound,
	};
}

export type { LoaderResult as CategoryDetailLoaderResult };
