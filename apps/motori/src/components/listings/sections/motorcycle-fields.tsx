// Motorcycle fields rendered for the sale category: the required ones (make/model, year)
// and the optional ones (type, engine_cc, required_license).

import { Input } from "@motori/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@motori/ui/select";
import { MakeModelSelect } from "~/components/listings/make-model-select";
import { CURRENT_YEAR, LICENSE_CLASSES, MOTORCYCLE_TYPES } from "~/lib/constants";
import { useTranslation } from "~/lib/i18n";
import { errorProps, FieldError, NOT_CHOSEN } from "./shared-fields";

/** The details the generated title is made from. */
export interface BikeDetails {
	make_id: string;
	make_name: string;
	model_id: string | null;
	model_name: string;
	year: number | "";
}

export interface MotorcycleFieldsProps {
	// biome-ignore lint/suspicious/noExplicitAny: TanStack Form's TFormState is the merged shell shape — sections see a flat any here
	form: any;
	onDetailsChange: (details: Partial<BikeDetails>) => void;
}

type MetaState = { state: { meta: { errors: unknown[] } } };

export function MakeModelFields({ form, onDetailsChange }: MotorcycleFieldsProps) {
	return (
		<form.Field name="make_id">
			{(makeField: MetaState) => (
				<form.Field name="model_id">
					{(modelField: MetaState) => (
						<MakeModelSelect
							initialMakeId={form.getFieldValue("make_id")}
							initialModelId={form.getFieldValue("model_id")}
							onMakeChange={(make) => onDetailsChange({ make_id: make.id, make_name: make.name })}
							onModelChange={(model) =>
								onDetailsChange({ model_id: model?.id ?? null, model_name: model?.name ?? "" })
							}
							makeError={makeField.state.meta.errors[0]}
							modelError={modelField.state.meta.errors[0]}
							modelRequired
						/>
					)}
				</form.Field>
			)}
		</form.Field>
	);
}

export function YearField({ form, onDetailsChange }: MotorcycleFieldsProps) {
	const { t } = useTranslation("listings");

	return (
		<form.Field name="year">
			{(field: MetaState & { state: { value: number | "" }; handleBlur: () => void }) => (
				<div>
					<label htmlFor="year" className="mb-1 block text-sm font-medium text-foreground">
						{t("form.fields.year")} <span className="text-destructive">*</span>
					</label>
					<Input
						id="year"
						{...errorProps("year", field.state.meta.errors)}
						type="number"
						min={1970}
						max={CURRENT_YEAR + 1}
						value={field.state.value ?? ""}
						onBlur={field.handleBlur}
						onChange={(e) =>
							onDetailsChange({ year: e.target.value === "" ? "" : e.target.valueAsNumber })
						}
					/>
					<FieldError id="year" errors={field.state.meta.errors} />
				</div>
			)}
		</form.Field>
	);
}

export function MotorcycleTypeField({ form }: Pick<MotorcycleFieldsProps, "form">) {
	const { t } = useTranslation("listings");

	return (
		<form.Field name="motorcycle_type">
			{(field: {
				state: { value: string; meta: { errors: unknown[] } };
				handleChange: (v: string) => void;
			}) => (
				<div>
					<label
						htmlFor="motorcycle_type"
						className="mb-1 block text-sm font-medium text-foreground"
					>
						{t("form.fields.type")}
					</label>
					<Select
						value={field.state.value}
						onValueChange={(v) => field.handleChange(v === NOT_CHOSEN ? "" : v)}
					>
						<SelectTrigger
							id="motorcycle_type"
							{...errorProps("motorcycle_type", field.state.meta.errors)}
						>
							<SelectValue placeholder={t("form.fields.typePlaceholder")} />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NOT_CHOSEN}>{t("form.fields.notChosen")}</SelectItem>
							{MOTORCYCLE_TYPES.map((mt) => (
								<SelectItem key={mt.value} value={mt.value}>
									{mt.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<FieldError id="motorcycle_type" errors={field.state.meta.errors} />
				</div>
			)}
		</form.Field>
	);
}

export function MotorcycleOptionalFields({ form }: Pick<MotorcycleFieldsProps, "form">) {
	const { t } = useTranslation("listings");

	return (
		<div className="grid grid-cols-2 gap-4">
			<form.Field name="engine_cc">
				{(field: {
					state: { value: number | null; meta: { errors: unknown[] } };
					handleBlur: () => void;
					handleChange: (v: number | null) => void;
				}) => (
					<div>
						<label htmlFor="engine_cc" className="mb-1 block text-sm font-medium text-foreground">
							{t("form.fields.engineCc")}
						</label>
						<Input
							id="engine_cc"
							{...errorProps("engine_cc", field.state.meta.errors)}
							type="number"
							min={50}
							max={3000}
							value={field.state.value ?? ""}
							onBlur={field.handleBlur}
							onChange={(e) =>
								field.handleChange(e.target.value === "" ? null : e.target.valueAsNumber)
							}
						/>
						<FieldError id="engine_cc" errors={field.state.meta.errors} />
					</div>
				)}
			</form.Field>
			<form.Field name="required_license">
				{(field: {
					state: { value: string | null; meta: { errors: unknown[] } };
					handleChange: (v: string | null) => void;
				}) => (
					<fieldset
						className="min-w-0"
						// No errorProps(): aria-invalid is not allowed on a group; only aria-describedby links the error.
						aria-describedby={
							field.state.meta.errors.some((e) => e != null) ? "required_license-error" : undefined
						}
					>
						<legend className="mb-1 block text-sm font-medium text-foreground">
							{t("form.fields.requiredLicense")}
						</legend>
						<div className="flex gap-2">
							{LICENSE_CLASSES.map((cls) => (
								<button
									key={cls.value}
									type="button"
									title={cls.description}
									onClick={() =>
										field.handleChange(field.state.value === cls.value ? null : cls.value)
									}
									className={`flex-1 rounded-md border py-2 text-sm font-medium transition-colors ${
										field.state.value === cls.value
											? "border-foreground bg-primary text-primary-foreground"
											: "border-border bg-background text-foreground hover:bg-muted-light"
									}`}
								>
									{cls.label}
								</button>
							))}
						</div>
						<FieldError id="required_license" errors={field.state.meta.errors} />
					</fieldset>
				)}
			</form.Field>
		</div>
	);
}
