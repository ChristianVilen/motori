// Part category section adapter.
// Owns: part_category, compatible make/model, oem_number, condition, price. The shell renders
// the condition.

import { Input } from "@motori/ui/input";
import { MakeModelSelect } from "~/components/listings/make-model-select";
import { PART_CATEGORIES } from "~/lib/constants";
import { useTranslation } from "~/lib/i18n";
import type { CONDITIONS, ListingFormData } from "~/lib/validators";
import { errorProps, FieldError, TitleField } from "./shared-fields";
import type { CategoryFormSection, SharedPayload } from "./types";

type Condition = (typeof CONDITIONS)[number];

export interface PartFieldValues {
	part_part_category: string;
	part_compatible_make_id: string | null;
	part_compatible_model_id: string | null;
	part_oem_number: string | null;
	part_condition: Condition | "";
	part_price: number;
}

export const partSection: CategoryFormSection<"part", PartFieldValues> = {
	category: "part",
	defaultValues: (initial) => {
		const v = initial?.category === "part" ? initial : undefined;
		return {
			part_part_category: v?.part_category ?? "",
			part_compatible_make_id: v?.compatible_make_id ?? null,
			part_compatible_model_id: v?.compatible_model_id ?? null,
			part_oem_number: v?.oem_number ?? null,
			part_condition: v?.condition ?? "",
			part_price: v?.price ?? ("" as unknown as number),
		};
	},
	fieldKeys: [
		"part_part_category",
		"part_compatible_make_id",
		"part_compatible_model_id",
		"part_oem_number",
		"part_condition",
		"part_price",
	],
	toPayload: (
		shared: SharedPayload,
		value: PartFieldValues,
	): Extract<ListingFormData, { category: "part" }> => ({
		category: "part",
		title: shared.title,
		city: shared.city,
		region: shared.region,
		postal_code: shared.postal_code,
		description: shared.description,
		part_category: value.part_part_category,
		compatible_make_id: value.part_compatible_make_id,
		compatible_model_id: value.part_compatible_model_id,
		oem_number: value.part_oem_number,
		condition: value.part_condition || null,
		price: value.part_price,
		images: shared.images,
	}),
};

interface PartFieldsProps {
	// biome-ignore lint/suspicious/noExplicitAny: tanstack-form prop
	form: any;
}

export function PartFields({ form }: PartFieldsProps) {
	const { t } = useTranslation("listings");

	return (
		<>
			<TitleField form={form} />
			<form.Field name="part_part_category">
				{(field: {
					state: { value: string; meta: { errors: unknown[] } };
					handleChange: (v: string) => void;
				}) => (
					<div>
						<label
							htmlFor="part_part_category"
							className="mb-1 block text-sm font-medium text-foreground"
						>
							{t("form.fields.partCategory")} <span className="text-destructive">*</span>
						</label>
						<select
							id="part_part_category"
							{...errorProps("part_part_category", field.state.meta.errors)}
							value={field.state.value ?? ""}
							onChange={(e) => field.handleChange(e.target.value)}
							className="h-10 w-full rounded-md border border-input bg-background px-3 text-base text-foreground md:text-sm"
						>
							<option value="">{t("form.fields.partCategoryPlaceholder")}</option>
							{PART_CATEGORIES.map((c) => (
								<option key={c.value} value={c.value}>
									{c.label}
								</option>
							))}
						</select>
						<FieldError id="part_part_category" errors={field.state.meta.errors} />
					</div>
				)}
			</form.Field>
			<form.Field name="part_price">
				{(field: {
					state: { value: number | ""; meta: { errors: unknown[] } };
					handleBlur: () => void;
					handleChange: (v: number) => void;
				}) => (
					<div>
						<label htmlFor="part_price" className="mb-1 block text-sm font-medium text-foreground">
							{t("form.fields.price")} <span className="text-destructive">*</span>
						</label>
						<Input
							id="part_price"
							{...errorProps("part_price", field.state.meta.errors)}
							type="number"
							min={1}
							value={field.state.value ?? ""}
							onBlur={field.handleBlur}
							onChange={(e) =>
								field.handleChange(
									e.target.value === "" ? ("" as unknown as number) : e.target.valueAsNumber,
								)
							}
						/>
						<FieldError id="part_price" errors={field.state.meta.errors} />
					</div>
				)}
			</form.Field>
		</>
	);
}

export function PartOptionalFields({ form }: PartFieldsProps) {
	const { t } = useTranslation("listings");

	return (
		<>
			<form.Field name="part_compatible_make_id">
				{(makeField: { handleChange: (v: string | null) => void }) => (
					<form.Field name="part_compatible_model_id">
						{(modelField: { handleChange: (v: string | null) => void }) => (
							<MakeModelSelect
								initialMakeId={form.getFieldValue("part_compatible_make_id")}
								initialModelId={form.getFieldValue("part_compatible_model_id")}
								onMakeChange={(make) => makeField.handleChange(make.id)}
								onModelChange={(model) => modelField.handleChange(model?.id ?? null)}
								onMakeClear={() => makeField.handleChange(null)}
								makeLabel={t("form.fields.compatibleMake")}
								modelLabel={t("form.fields.compatibleModel")}
							/>
						)}
					</form.Field>
				)}
			</form.Field>
			<form.Field name="part_oem_number">
				{(field: {
					state: { value: string | null; meta: { errors: unknown[] } };
					handleChange: (v: string | null) => void;
				}) => (
					<div className="w-1/2 pr-2">
						<label
							htmlFor="part_oem_number"
							className="mb-1 block text-sm font-medium text-foreground"
						>
							{t("form.fields.oemNumber")}
						</label>
						<Input
							id="part_oem_number"
							{...errorProps("part_oem_number", field.state.meta.errors)}
							value={field.state.value ?? ""}
							onChange={(e) => field.handleChange(e.target.value || null)}
							maxLength={50}
						/>
						<FieldError id="part_oem_number" errors={field.state.meta.errors} />
					</div>
				)}
			</form.Field>
		</>
	);
}
