// src/routes/ilmoitukset/uusi.tsx
import { ConfirmDialog } from "@motori/ui/confirm-dialog";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { type DraftChange, ListingForm } from "~/components/listings/listing-form";
import {
	existingImage,
	type ImageItem,
	pendingImage,
} from "~/components/listings/use-image-upload";
import { categoryDetailPath } from "~/lib/category-routes";
import { SITE_NAME } from "~/lib/constants";
import { AppError } from "~/lib/errors";
import { useTranslation } from "~/lib/i18n";
import { getValidationT } from "~/lib/i18n/validation";
import { deleteDraft, type ListingDraft, loadDraft, saveDraft } from "~/lib/listing-draft";
import { createListing } from "~/lib/listings-commands";
import { log } from "~/lib/log";
import { EVENTS } from "~/lib/log/events";
import { protectedMutation } from "~/lib/middleware";
import { getProfileForEdit } from "~/lib/profile.server";
import { getSeller } from "~/lib/seller";
import { requireUserId } from "~/lib/session";
import { computeListingSlug } from "~/lib/slug";
import type { ListingFormData } from "~/lib/validators";
import { isValidImageUrl, listingFormSchema } from "~/lib/validators";

const createListingFn = createServerFn({ method: "POST" })
	.middleware(protectedMutation("create-listing", 5, 60))
	.validator((data: ListingFormData) => listingFormSchema(getValidationT()).parse(data))
	.handler(async ({ data }) => {
		const userId = await requireUserId();
		if (
			data.images.some(
				(img) =>
					!isValidImageUrl(img.url) || (img.thumbnail_url && !isValidImageUrl(img.thumbnail_url)),
			)
		) {
			throw new AppError("listing.invalid_image", { field: "images" });
		}

		const profile = await getProfileForEdit(userId);
		const result = await createListing(userId, data);

		log.event(EVENTS.listing.created, { listingId: result.id });

		return { ...result, offerPhone: !!profile && !profile.phone };
	});

export const Route = createFileRoute("/ilmoitukset/uusi")({
	loader: () => getSeller(),
	head: () => ({
		meta: [{ title: `Uusi ilmoitus — ${SITE_NAME}` }],
	}),
	component: NewListingPage,
});

type RestoredDraft = Omit<ListingDraft, "images"> & { images: ImageItem[] };

async function restoreDraft(): Promise<RestoredDraft | null> {
	const draft = await loadDraft();
	if (!draft) {
		return null;
	}
	const images = await Promise.allSettled(
		draft.images.map((image) =>
			"file" in image ? pendingImage(image.file) : existingImage(image),
		),
	);
	return {
		...draft,
		images: images.flatMap((image) => (image.status === "fulfilled" ? [image.value] : [])),
	};
}

function NewListingPage() {
	const { t } = useTranslation("listings");
	const { t: tCommon } = useTranslation("common");
	const seller = Route.useLoaderData();
	const navigate = useNavigate();
	const router = useRouter();
	// Undefined until the browser storage has been read: the server cannot see the draft.
	const [draft, setDraft] = useState<RestoredDraft | null | undefined>();
	const [hasDraft, setHasDraft] = useState(false);
	const [confirmClear, setConfirmClear] = useState(false);
	const [formKey, setFormKey] = useState(0);
	const saving = useRef(true);

	useEffect(() => {
		restoreDraft().then((restored) => {
			setDraft(restored);
			setHasDraft(restored !== null);
		});
	}, []);

	const handleDraftChange = useCallback(async (change: DraftChange) => {
		if (!saving.current) {
			return;
		}
		if (await saveDraft(change)) {
			// A listing published while this write was running has no draft any more.
			setHasDraft(saving.current);
			return;
		}
		// A draft that lost its photos would mislead, so the form goes on without one.
		saving.current = false;
		setHasDraft(false);
		await deleteDraft();
	}, []);

	async function clearDraft() {
		setConfirmClear(false);
		await deleteDraft();
		// The seller may have confirmed the email since the loader ran.
		await router.invalidate();
		setDraft(null);
		setHasDraft(false);
		setFormKey((key) => key + 1);
	}

	async function handleSubmit(data: ListingFormData) {
		const result = await createListingFn({ data });
		saving.current = false;
		await deleteDraft();
		const slug = computeListingSlug(result.makeSlug, result.modelName, result.city);
		navigate({
			href: categoryDetailPath(data.category, result.shortId, slug),
			replace: true,
			state: { offerPhone: result.offerPhone },
		});
		toast.success(t("create.published"));
	}

	return (
		<div className="min-h-screen bg-background">
			<div className="mx-auto max-w-2xl px-4 py-8">
				<div className="mb-6">
					<h1 className="text-2xl font-bold text-primary">{t("create.pageTitle")}</h1>
					<p className="mt-1 text-sm text-muted">{t("create.pageSubtitle")}</p>
					{hasDraft ? (
						<p className="mt-1 text-sm text-muted">
							{t("create.draftSaved")}{" "}
							<button
								type="button"
								data-testid="listing-draft-clear"
								onClick={() => setConfirmClear(true)}
								className="min-h-6 text-foreground underline"
							>
								{t("create.draftClear")}
							</button>
						</p>
					) : null}
				</div>
				{draft === undefined ? (
					<div aria-hidden="true" className="space-y-6">
						<div className="h-40 rounded-lg border border-border bg-card" />
						<div className="h-56 rounded-lg border border-border bg-card" />
						<div className="h-96 rounded-lg border border-border bg-card" />
					</div>
				) : (
					<ListingForm
						key={formKey}
						seller={seller}
						initialCategory={draft?.category}
						initialImages={draft?.images}
						draftValues={draft?.values}
						onDraftChange={handleDraftChange}
						onSubmit={handleSubmit}
						submitLabel={t("create.submitLabel")}
					/>
				)}
				<ConfirmDialog
					open={confirmClear}
					title={t("create.draftClearConfirm")}
					confirmLabel={t("create.draftClear")}
					cancelLabel={tCommon("actions.cancel")}
					destructive
					onConfirm={clearDraft}
					onCancel={() => setConfirmClear(false)}
				/>
			</div>
		</div>
	);
}
