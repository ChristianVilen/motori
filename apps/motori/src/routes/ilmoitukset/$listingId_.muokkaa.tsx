// src/routes/ilmoitukset/$listingId_.muokkaa.tsx
// Trailing underscore on $listingId_ opts out of $listingId_.$slug.tsx as parent layout.

import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ListingForm } from "~/components/listings/listing-form";
import { categoryDetailPath } from "~/lib/category-routes";
import { centsToEuros } from "~/lib/currency";
import type { ListingCategory } from "~/lib/db/schema";
import { AppError } from "~/lib/errors";
import { useTranslation } from "~/lib/i18n";
import { getValidationT } from "~/lib/i18n/validation";
import { updateListing } from "~/lib/listings-commands";
import { getListingForEdit } from "~/lib/listings-detail";
import { log } from "~/lib/log";
import { EVENTS } from "~/lib/log/events";
import { protectedMutation } from "~/lib/middleware";
import { requireSessionOrRedirect, requireUserId } from "~/lib/session";
import { computeListingSlug } from "~/lib/slug";
import type { ListingFormData } from "~/lib/validators";
import { isValidImageUrl, listingFormSchema } from "~/lib/validators";

const getListingForEditFn = createServerFn({ method: "GET" })
	.inputValidator((shortId: string) => shortId)
	.handler(async ({ data: shortId }) => {
		const result = await getListingForEdit(shortId, await requireUserId());
		if (!result) {
			throw new AppError("listing.forbidden");
		}
		return result;
	});

const updateListingFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("update-listing", 5, 60))
	.inputValidator((data: { id: string; form: ListingFormData }) => ({
		id: data.id,
		form: listingFormSchema(getValidationT()).parse(data.form),
	}))
	.handler(async ({ data }) => {
		const userId = await requireUserId();
		if (
			data.form.images.some(
				(img) =>
					!isValidImageUrl(img.url) || (img.thumbnail_url && !isValidImageUrl(img.thumbnail_url)),
			)
		) {
			throw new AppError("listing.invalid_image", { field: "images" });
		}

		await updateListing(data.id, userId, data.form);

		log.event(EVENTS.listing.updated, {
			listingId: data.id,
			fields: Object.keys(data.form).filter((k) => k !== "id"),
		});
	});

export const Route = createFileRoute("/ilmoitukset/$listingId_/muokkaa")({
	loader: async ({ params, location }) => {
		await requireSessionOrRedirect(location.pathname);
		const result = await getListingForEditFn({ data: params.listingId });
		if (!result) {
			throw notFound();
		}
		return result;
	},
	component: EditListingPage,
	notFoundComponent: () => {
		const { t } = useTranslation("listings");
		return (
			<div className="flex min-h-screen flex-col items-center justify-center gap-4">
				<h1 className="font-heading text-2xl font-bold text-foreground">{t("edit.notFound")}</h1>
				<Link to="/omat" className="text-sm text-foreground underline">
					{t("edit.notFoundBack")}
				</Link>
			</div>
		);
	},
});

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: form component with conditional fields
function EditListingPage() {
	const { t } = useTranslation("listings");
	const { listing, sale, gear, part, images, makeSlug, modelName } = Route.useLoaderData();
	const navigate = useNavigate();

	const sharedInitial = {
		title: listing.title,
		city: listing.city,
		region: listing.region,
		postal_code: listing.postal_code ?? "",
		description: listing.description,
	};

	let initialValues: Partial<ListingFormData>;
	if (listing.category === "sale") {
		initialValues = {
			...sharedInitial,
			category: "sale",
			make_id: listing.make_id ?? undefined,
			model_id: listing.model_id ?? null,
			year: listing.year ?? undefined,
			engine_cc: listing.engine_cc,
			motorcycle_type: listing.motorcycle_type ?? undefined,
			required_license: listing.required_license,
			price: sale?.price ? centsToEuros(sale.price) : 0,
			condition: (sale?.condition ?? "good") as "new" | "excellent" | "good" | "fair" | "poor",
			km_driven: sale?.km_driven ?? null,
			color: sale?.color ?? null,
			owner_count: sale?.owner_count ?? null,
			power_kw: sale?.power_kw ?? null,
			trade_possible: sale?.trade_possible ?? false,
			negotiable: sale?.negotiable ?? false,
		} as Partial<ListingFormData>;
	} else if (listing.category === "gear") {
		initialValues = {
			...sharedInitial,
			category: "gear",
			gear_type: (gear?.gear_type ?? "other") as
				| "helmet"
				| "jacket"
				| "pants"
				| "boots"
				| "gloves"
				| "other",
			size: gear?.size ?? null,
			brand: gear?.brand ?? null,
			condition: (gear?.condition ?? "good") as "new" | "excellent" | "good" | "fair" | "poor",
			price: gear?.price ? centsToEuros(gear.price) : 0,
		} as Partial<ListingFormData>;
	} else {
		initialValues = {
			...sharedInitial,
			category: "part",
			part_category: part?.part_category ?? "",
			compatible_make_id: part?.compatible_make_id ?? null,
			compatible_model_id: part?.compatible_model_id ?? null,
			oem_number: part?.oem_number ?? null,
			condition: (part?.condition ?? "good") as "new" | "excellent" | "good" | "fair" | "poor",
			price: part?.price ? centsToEuros(part.price) : 0,
		} as Partial<ListingFormData>;
	}

	async function handleSubmit(data: ListingFormData) {
		await updateListingFn({ data: { id: listing.id, form: data } });
		const slug = computeListingSlug(makeSlug ?? null, modelName ?? null, listing.city);
		navigate({
			href: categoryDetailPath(listing.category as ListingCategory, listing.short_id, slug),
			replace: true,
		});
		toast.success(t("edit.saved"));
	}

	const slug = computeListingSlug(makeSlug, modelName, listing.city);

	return (
		<div className="min-h-screen bg-background">
			<div className="mx-auto max-w-2xl px-4 py-8">
				<div className="mb-8">
					<Link
						to="/ilmoitukset/$listingId/$slug"
						params={{ listingId: listing.short_id, slug }}
						className="mb-4 flex items-center gap-1 text-sm text-muted hover:text-foreground"
					>
						<ArrowLeft className="h-4 w-4" />
						{t("edit.back")}
					</Link>
					<h1 className="text-2xl font-bold text-primary">{t("edit.pageTitle")}</h1>
					<p className="mt-1 text-sm text-muted">{listing.title}</p>
				</div>
				<ListingForm
					lockedCategory={listing.category as ListingCategory}
					initialCategory={listing.category as ListingCategory}
					initialValues={initialValues}
					initialImages={images.map((img) => ({ url: img.url, thumbnail_url: img.thumbnail_url }))}
					onSubmit={handleSubmit}
					submitLabel={t("edit.submitLabel")}
				/>
			</div>
		</div>
	);
}
