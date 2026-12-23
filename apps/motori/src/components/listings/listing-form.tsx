// src/components/listings/listing-form.tsx
// Shared between /ilmoitukset/uusi, /ilmoitukset/$listingId/muokkaa and /admin/users/$userId/ilmoitus.
//
// Shell responsibilities:
// - Category tile selection
// - Shared fields: images, city, postal_code, description, condition, generated sale title
// - Delegate category-specific fields to the per-category section adapters
// - On submit: seller account → new makes/models → photos → the active section's toPayload
// - On category switch: keep shared values, reset other sections' fields

import { Button } from "@motori/ui/button";
import { Input } from "@motori/ui/input";
import { Textarea } from "@motori/ui/textarea";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { ChevronDown, Shield, ShoppingCart, Wrench } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CitySelect } from "~/components/listings/city-select";
import { PhotoSection } from "~/components/listings/photo-section";
import type { BikeDetails } from "~/components/listings/sections/motorcycle-fields";
import { MotorcycleTypeField } from "~/components/listings/sections/motorcycle-fields";
import type { GearFieldValues } from "~/components/listings/sections/section-gear";
import {
	GearFields,
	GearOptionalFields,
	gearSection,
} from "~/components/listings/sections/section-gear";
import type { PartFieldValues } from "~/components/listings/sections/section-part";
import {
	PartFields,
	PartOptionalFields,
	partSection,
} from "~/components/listings/sections/section-part";
import type { SaleFieldValues } from "~/components/listings/sections/section-sale";
import {
	SaleFields,
	SaleOptionalFields,
	saleSection,
} from "~/components/listings/sections/section-sale";
import {
	ConditionSelect,
	errorProps,
	FieldError,
	TitleField,
} from "~/components/listings/sections/shared-fields";
import type { SharedPayload } from "~/components/listings/sections/types";
import { SellerAccountSection, useSellerAccount } from "~/components/listings/seller-account";
import {
	type ImageItem,
	provisionalImages,
	useImageUpload,
} from "~/components/listings/use-image-upload";
import type { ListingCategory } from "~/lib/db/schema";
import { handleAppError } from "~/lib/errors-client";
import { useTranslation } from "~/lib/i18n";
import type { DraftImage, ListingDraft } from "~/lib/listing-draft";
import { mapListingIssues } from "~/lib/listing-form-errors";
import { createMake, createModel } from "~/lib/makes";
import { pendingName } from "~/lib/pending-names";
import { buildSaleTitle, nextSaleTitle, type SaleTitleParts } from "~/lib/sale-title";
import type { Seller } from "~/lib/seller";
import type { ListingFormData } from "~/lib/validators";
import { listingFormSchema } from "~/lib/validators";

export type DraftChange = Omit<ListingDraft, "images"> & { images?: DraftImage[] };

interface ListingFormProps {
	lockedCategory?: ListingCategory;
	initialCategory?: ListingCategory;
	initialValues?: Partial<ListingFormData>;
	initialImages?: ImageItem[];
	/** Form values of an unfinished listing, as onDraftChange reported them. */
	draftValues?: Record<string, unknown>;
	onDraftChange?: (change: DraftChange) => void;
	/** Who fills in a new listing. The edit page and the admin's page for a business leave this out. */
	seller?: Seller;
	/** The business an admin adds the listing for. */
	imageOwnerId?: string;
	onSubmit: (data: ListingFormData) => Promise<void>;
	submitLabel: string;
}

const ALL_SECTIONS = [saleSection, gearSection, partSection] as const;

const sectionFor: Record<ListingCategory, (typeof ALL_SECTIONS)[number]> = {
	sale: saleSection,
	gear: gearSection,
	part: partSection,
};

const CATEGORY_ICONS: Record<ListingCategory, React.ReactNode> = {
	sale: <ShoppingCart className="h-6 w-6" />,
	gear: <Shield className="h-6 w-6" />,
	part: <Wrench className="h-6 w-6" />,
};

const MAKE_MODEL_KEYS = {
	sale: ["make_id", "model_id"],
	part: ["part_compatible_make_id", "part_compatible_model_id"],
} as const;

type ListingFormValues = {
	title: string;
	city: string;
	region: string;
	postal_code: string;
	description: string;
	make_id: string;
	make_name: string;
	model_id: string | null;
	model_name: string;
	year: number | "";
	engine_cc: number | null;
	motorcycle_type: string;
	required_license: "A1" | "A2" | "A" | null;
} & SaleFieldValues &
	GearFieldValues &
	PartFieldValues;

type BikeValues = Pick<ListingFormValues, "make_name" | "model_name" | "year">;

function titleParts(value: BikeValues): SaleTitleParts {
	return { make: value.make_name, model: value.model_name, year: value.year };
}

function isGeneratedTitle(value: BikeValues & { title: string }): boolean {
	return !value.title.trim() || value.title === buildSaleTitle(titleParts(value));
}

function buildFormPayload(
	value: ListingFormValues,
	category: ListingCategory,
	imageList: SharedPayload["images"],
): ListingFormData {
	const shared: SharedPayload = {
		title:
			category === "sale" && !value.title.trim() ? buildSaleTitle(titleParts(value)) : value.title,
		city: value.city,
		region: value.region,
		postal_code: value.postal_code || null,
		description: value.description,
		images: imageList,
	};
	const moto = {
		make_id: value.make_id,
		model_id: value.model_id,
		// "" slips through here and is caught by the schema parse with the Finnish message.
		year: value.year as number,
		engine_cc: value.engine_cc,
		motorcycle_type: value.motorcycle_type,
		required_license: value.required_license,
	};
	return sectionFor[category].toPayload(shared, value, moto);
}

function toDraftImage(item: ImageItem): DraftImage {
	return item.kind === "pending"
		? { file: item.file }
		: { url: item.url, thumbnail_url: item.thumbnailUrl };
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: form shell — remaining complexity is conditional JSX rendering per category
export function ListingForm(props: ListingFormProps) {
	const { initialValues, onSubmit, submitLabel, onDraftChange } = props;
	const { t } = useTranslation("listings");
	const { t: tCommon } = useTranslation("common");
	const { t: tErrors } = useTranslation("errors");

	const [category, setCategory] = useState<ListingCategory>(
		props.lockedCategory ?? props.initialCategory ?? "sale",
	);
	const images = useImageUpload(props.initialImages ?? [], props.imageOwnerId);
	const account = useSellerAccount(props.seller);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [invalidSubmits, setInvalidSubmits] = useState(0);
	const formRef = useRef<HTMLFormElement>(null);
	const bannerRef = useRef<HTMLDivElement>(null);
	const schema = useMemo(() => listingFormSchema(tCommon), [tCommon]);

	// After a rejected submit, move focus to the first flagged control in DOM order; the
	// banner is the fallback for rules with no control (required_license).
	useEffect(() => {
		if (invalidSubmits === 0) {
			return;
		}
		const flagged = formRef.current?.querySelectorAll<HTMLElement>('[aria-invalid="true"]') ?? [];
		for (const control of flagged) {
			const closed = control.closest("details");
			if (closed) {
				closed.open = true;
			}
		}
		const target = flagged[0] ?? bannerRef.current;
		target?.focus({ preventScroll: true });
		target?.scrollIntoView({ block: "center" });
	}, [invalidSubmits]);

	function rejectSubmit(message: string | null) {
		setSubmitError(message);
		setInvalidSubmits((n) => n + 1);
	}

	const defaultValues: ListingFormValues = {
		// Shared
		title: initialValues?.title ?? "",
		city: initialValues?.city ?? "",
		region: initialValues?.region ?? "",
		postal_code: initialValues?.postal_code ?? "",
		description: initialValues?.description ?? "",
		// Motorcycle fields — owned by the shell, used by the sale category.
		make_id: (initialValues as { make_id?: string } | undefined)?.make_id ?? "",
		make_name: "",
		model_id: (initialValues as { model_id?: string | null } | undefined)?.model_id ?? null,
		model_name: "",
		year: (initialValues as { year?: number } | undefined)?.year ?? "",
		engine_cc: (initialValues as { engine_cc?: number | null } | undefined)?.engine_cc ?? null,
		motorcycle_type:
			(initialValues as { motorcycle_type?: string } | undefined)?.motorcycle_type ?? "",
		required_license:
			(initialValues as { required_license?: "A1" | "A2" | "A" | null } | undefined)
				?.required_license ?? null,
		// Category-specific section defaults (no field name collisions).
		...saleSection.defaultValues(initialValues),
		...gearSection.defaultValues(initialValues),
		...partSection.defaultValues(initialValues),
		...(props.draftValues as Partial<ListingFormValues> | undefined),
	};

	const form = useForm({
		// After a submit attempt the schema check reruns on change, so errors clear as they're fixed.
		validationLogic: revalidateLogic({ mode: "blur", modeAfterSubmission: "change" }),
		validators: {
			onDynamic: ({ value, formApi }) => {
				const parsed = schema.safeParse(
					buildFormPayload(value, category, provisionalImages(images.items)),
				);
				if (parsed.success) {
					return undefined;
				}
				const { fieldErrors } = mapListingIssues(parsed.error.issues, category, Object.keys(value));
				if (category === "sale" && isGeneratedTitle(value)) {
					// The missing make, model or year is flagged already.
					delete fieldErrors.title;
				}
				// Only surface errors on fields the user has visited, until a
				// submit attempt puts every remaining problem on screen.
				const showAll = formApi.state.submissionAttempts > 0;
				const fields: Record<string, string> = {};
				for (const [field, message] of Object.entries(fieldErrors)) {
					if (showAll || formApi.getFieldMeta(field as never)?.isBlurred) {
						fields[field] = message;
					}
				}
				return Object.keys(fields).length > 0 ? { fields } : undefined;
			},
		},
		onSubmitInvalid: () => {
			account.validate();
			rejectSubmit(t("form.submit.checkFields"));
		},
		defaultValues,
		onSubmit: async ({ value }) => {
			setSubmitError(null);
			const accountValid = account.validate();
			// Validate with pending files as placeholders BEFORE uploading anything,
			// so a rejected form never orphans uploaded blobs.
			const problem = findProblem(value);
			if (problem || !accountValid) {
				rejectSubmit(problem ?? t("form.submit.checkFields"));
				return;
			}
			try {
				const step = await account.advance();
				if (step !== "ready") {
					if (step === "invalid") {
						rejectSubmit(null);
					}
					return;
				}
				await createPendingNames();
				const allImages = await images.uploadFiles();
				// parse, not safeParse: the provisional pass already validated everything
				// but the URLs — a failure here is an upload-endpoint bug and the catch
				// below surfaces it as a generic error.
				await onSubmit(schema.parse(buildFormPayload(form.state.values, category, allImages)));
			} catch (err) {
				const fieldError = handleAppError(err, tErrors);
				if (fieldError) {
					setSubmitError(fieldError.message);
				}
			}
		},
	});

	function findProblem(value: ListingFormValues): string | null {
		const provisional = schema.safeParse(
			buildFormPayload(value, category, provisionalImages(images.items)),
		);
		if (provisional.success) {
			return null;
		}
		const { fieldErrors, unmapped } = mapListingIssues(
			provisional.error.issues,
			category,
			Object.keys(value),
		);
		// Fallback: the submit-time onDynamic pass already catches mappable
		// issues on these same values; unmapped ones (images) hit the banner.
		for (const [field, message] of Object.entries(fieldErrors)) {
			form.setFieldMeta(field as never, (prev) => ({
				...prev,
				errorMap: { ...prev.errorMap, onSubmit: message },
			}));
		}
		return unmapped[0] ?? t("form.submit.checkFields");
	}

	// The new ids go into the form, so a retry does not create the same make twice.
	async function createPendingNames() {
		if (category === "gear") {
			return;
		}
		const [makeKey, modelKey] = MAKE_MODEL_KEYS[category];
		const newMake = pendingName(form.getFieldValue(makeKey));
		if (newMake) {
			const make = await createMake({ data: newMake });
			form.setFieldValue(makeKey, make.id);
		}
		const makeId = form.getFieldValue(makeKey);
		const newModel = pendingName(form.getFieldValue(modelKey));
		if (makeId && newModel) {
			const model = await createModel({ data: { makeId, name: newModel } });
			form.setFieldValue(modelKey, model.id);
		}
	}

	const savedDraft = useRef<{ form: string; images: ImageItem[] } | null>(null);
	useEffect(() => {
		if (!onDraftChange) {
			return;
		}
		function saveChanges() {
			const { values } = form.state;
			const current = { form: JSON.stringify([category, values]), images: images.items };
			const saved = savedDraft.current;
			savedDraft.current = current;
			if (!saved || (saved.form === current.form && saved.images === current.images)) {
				return;
			}
			onDraftChange?.({
				category,
				values: { ...values },
				images: saved.images === current.images ? undefined : current.images.map(toDraftImage),
			});
		}
		saveChanges();
		const subscription = form.store.subscribe(saveChanges);
		return () => subscription.unsubscribe();
	}, [form, category, images.items, onDraftChange]);

	function handleBikeDetails(next: Partial<BikeDetails>) {
		const prev = form.state.values;
		const merged = { ...prev, ...next };
		for (const [key, value] of Object.entries(next)) {
			form.setFieldValue(key as keyof BikeDetails, value as never);
		}
		// The select also reports the saved make and model when it opens. That is not a change,
		// and it must not touch the title of an existing listing.
		if (
			merged.make_id !== prev.make_id ||
			merged.model_id !== prev.model_id ||
			merged.year !== prev.year
		) {
			form.setFieldValue("title", nextSaleTitle(prev.title, titleParts(prev), titleParts(merged)));
		}
	}

	function handleCategoryChange(next: ListingCategory) {
		if (isGeneratedTitle(form.state.values)) {
			form.setFieldValue(
				"title",
				next === "sale" ? buildSaleTitle(titleParts(form.state.values)) : "",
			);
		}
		setCategory(next);
		// Reset every other section's fields to defaults; keep shared values intact.
		for (const section of ALL_SECTIONS) {
			if (section.category === next) {
				continue;
			}
			// biome-ignore lint/suspicious/noExplicitAny: section adapters are heterogeneous
			const defaults = section.defaultValues(undefined) as Record<string, any>;
			for (const key of section.fieldKeys) {
				form.setFieldValue(key as never, defaults[key as string] as never);
			}
		}
	}

	return (
		<form
			ref={formRef}
			// The browser cannot point at an invalid field in the closed section, so the
			// submit would stop without a message.
			noValidate
			data-testid="listing-form"
			onSubmit={(e) => {
				e.preventDefault();
				form.handleSubmit();
			}}
			className="space-y-6"
		>
			{!props.lockedCategory && (
				<section className="rounded-lg border border-border bg-card p-4 sm:p-6">
					<h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
						{t("form.sections.category")}
					</h2>
					<div className="grid grid-cols-3 gap-3">
						{(["sale", "gear", "part"] as const).map((cat) => (
							<button
								key={cat}
								type="button"
								onClick={() => handleCategoryChange(cat)}
								data-testid={`category-tile-${cat}`}
								aria-pressed={category === cat}
								className={`flex flex-col items-center gap-2 rounded-lg border px-2 py-4 text-sm font-medium transition-colors ${
									category === cat
										? "border-foreground bg-card text-foreground ring-1 ring-foreground"
										: "border-border bg-card text-foreground hover:border-foreground"
								}`}
							>
								{CATEGORY_ICONS[cat]}
								{t(`form.categories.${cat}`)}
							</button>
						))}
					</div>
				</section>
			)}

			<PhotoSection
				images={images}
				missingError={
					invalidSubmits > 0 && images.items.length === 0
						? tCommon("validation.imagesRequired")
						: undefined
				}
			/>

			<section className="rounded-lg border border-border bg-card p-4 sm:p-6">
				<h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
					{t("form.sections.details")}
				</h2>
				<div className="space-y-4">
					{category === "sale" && <SaleFields form={form} onDetailsChange={handleBikeDetails} />}
					{category === "gear" && <GearFields form={form} />}
					{category === "part" && <PartFields form={form} />}
					<form.Field name="city">
						{(field) => (
							<div>
								<label htmlFor="city" className="mb-1 block text-sm font-medium text-foreground">
									{t("form.fields.city")} <span className="text-destructive">*</span>
								</label>
								<CitySelect
									id="city"
									{...errorProps("city", field.state.meta.errors)}
									value={field.state.value}
									placeholder={t("form.fields.cityPlaceholder")}
									onBlur={field.handleBlur}
									onChange={(city, region) => {
										field.handleChange(city);
										form.setFieldValue("region", region);
									}}
								/>
								<FieldError id="city" errors={field.state.meta.errors} />
							</div>
						)}
					</form.Field>
				</div>
			</section>

			<details
				open={!!props.lockedCategory}
				data-testid="listing-form-more"
				className="group rounded-lg border border-border bg-card"
			>
				<summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-4 font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
					{t("form.sections.moreDetails")}
					<ChevronDown
						size={20}
						aria-hidden="true"
						className="text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
					/>
				</summary>
				<div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
					<p className="text-sm text-muted">
						{t(category === "sale" ? "form.fields.filterHintSale" : "form.fields.filterHint")}
					</p>
					{category === "sale" && <MotorcycleTypeField form={form} />}
					<form.Field key={category} name={`${category}_condition`}>
						{(field) => (
							<ConditionSelect
								value={field.state.value}
								onChange={(v) => field.handleChange(v as typeof field.state.value)}
								errors={field.state.meta.errors}
							/>
						)}
					</form.Field>
					<form.Field name="description">
						{(field) => (
							<div>
								<label
									htmlFor="description"
									className="mb-1 block text-sm font-medium text-foreground"
								>
									{t("form.fields.description")}
								</label>
								<Textarea
									id="description"
									{...errorProps("description", field.state.meta.errors)}
									rows={6}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									className="resize-y"
								/>
								<p className="mt-1 text-xs text-muted">
									{t("form.fields.descriptionCharCount", { n: field.state.value.length })}
								</p>
								<FieldError id="description" errors={field.state.meta.errors} />
							</div>
						)}
					</form.Field>
					{category === "sale" && (
						<>
							<TitleField form={form} generated />
							<SaleOptionalFields form={form} />
						</>
					)}
					{category === "gear" && <GearOptionalFields form={form} />}
					{category === "part" && <PartOptionalFields form={form} />}
					<form.Field name="postal_code">
						{(field) => (
							<div className="w-1/2 pr-2">
								<label
									htmlFor="postal_code"
									className="mb-1 block text-sm font-medium text-foreground"
								>
									{t("form.fields.postalCode")}
								</label>
								<Input
									id="postal_code"
									{...errorProps("postal_code", field.state.meta.errors)}
									autoComplete="postal-code"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={(e) => field.handleChange(e.target.value)}
									maxLength={10}
								/>
								<FieldError id="postal_code" errors={field.state.meta.errors} />
							</div>
						)}
					</form.Field>
				</div>
			</details>

			{account.visible ? <SellerAccountSection account={account} /> : null}

			{!!submitError && (
				<div
					ref={bannerRef}
					tabIndex={-1}
					role="alert"
					className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive"
				>
					{submitError}
				</div>
			)}

			<form.Subscribe selector={(s) => s.isSubmitting}>
				{(isSubmitting) => (
					<Button
						type="submit"
						disabled={isSubmitting}
						data-page-primary
						variant="reflector"
						className="w-full"
						size="lg"
						data-testid="listing-form-submit"
					>
						{images.uploadProgress ??
							(isSubmitting
								? t("form.submit.saving")
								: account.codeSent
									? t("create.confirmLabel")
									: submitLabel)}
					</Button>
				)}
			</form.Subscribe>
		</form>
	);
}
