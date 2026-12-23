import { Button } from "@motori/ui/button";
import { Input } from "@motori/ui/input";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CitySelect } from "~/components/listings/city-select";
import { errorProps, FieldError } from "~/components/listings/sections/shared-fields";
import { saveBusinessFn } from "~/lib/admin-business";
import { type BusinessFormData, businessFormSchema } from "~/lib/business";

interface BusinessFormProps {
	userId: string;
	email: string;
	initialValues: BusinessFormData;
	onSaved: () => void;
	onCancel: () => void;
}

export function BusinessForm({
	userId,
	email,
	initialValues,
	onSaved,
	onCancel,
}: BusinessFormProps) {
	const [values, setValues] = useState(initialValues);
	const [errors, setErrors] = useState<Partial<Record<keyof BusinessFormData, string[]>>>({});
	const [saving, setSaving] = useState(false);
	const nameRef = useRef<HTMLInputElement>(null);

	useEffect(() => nameRef.current?.focus(), []);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		const parsed = businessFormSchema.safeParse(values);
		if (!parsed.success) {
			setErrors(parsed.error.flatten().fieldErrors);
			return;
		}
		setErrors({});
		setSaving(true);
		try {
			await saveBusinessFn({ data: { userId, business: parsed.data } });
			toast.success("Business account saved");
			onSaved();
		} catch {
			toast.error("Could not save the business account. Try again.");
		} finally {
			setSaving(false);
		}
	}

	function textField(
		field: "name" | "businessId" | "website",
		label: string,
		props: React.ComponentProps<typeof Input>,
	) {
		const id = `business-${field}`;
		const fieldErrors = errors[field] ?? [];
		return (
			<div>
				<label htmlFor={id} className="mb-1 block text-sm font-medium text-foreground">
					{label}
				</label>
				<Input
					id={id}
					{...errorProps(id, fieldErrors)}
					value={values[field]}
					onChange={(e) => setValues((prev) => ({ ...prev, [field]: e.target.value }))}
					{...props}
				/>
				<FieldError id={id} errors={fieldErrors} />
			</div>
		);
	}

	return (
		<form
			noValidate
			data-testid="business-form"
			onSubmit={handleSubmit}
			className="mb-6 rounded-lg border border-border bg-card p-4"
		>
			<h2 className="text-base font-bold text-foreground">Business account</h2>
			<p className="mb-4 break-all text-sm text-muted">{email}</p>
			<div className="grid gap-4 md:grid-cols-2">
				{textField("name", "Business name", { ref: nameRef, required: true })}
				{textField("businessId", "Y-tunnus", { placeholder: "1234567-1", required: true })}
				<div>
					<label htmlFor="business-city" className="mb-1 block text-sm font-medium text-foreground">
						City (optional)
					</label>
					<CitySelect
						id="business-city"
						value={values.city}
						onChange={(city) => setValues((prev) => ({ ...prev, city }))}
					/>
				</div>
				{textField("website", "Website (optional)", { type: "url", placeholder: "https://" })}
			</div>
			<div className="mt-4 flex gap-2">
				<Button type="submit" disabled={saving}>
					{saving ? "Saving…" : "Save"}
				</Button>
				<Button type="button" variant="outline" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</form>
	);
}
