// Offered to the seller once, right after publishing. uusi.tsx turns it on through the
// history state, so it does not come back on later visits to the listing.

import { Button } from "@motori/ui/button";
import { Input } from "@motori/ui/input";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "~/lib/i18n";
import { sharePhoneFn } from "~/lib/seller";
import { validateFinnishPhone } from "~/lib/validators";
import { errorProps, FieldError } from "./sections/shared-fields";

declare module "@tanstack/react-router" {
	interface HistoryState {
		offerPhone?: boolean;
	}
}

function isValidPhone(phone: string): boolean {
	try {
		return validateFinnishPhone(phone) !== "";
	} catch {
		return false;
	}
}

export function PhoneOffer() {
	const { t } = useTranslation(["listings", "errors"]);
	const navigate = useNavigate();
	const router = useRouter();
	const offered = useRouterState({ select: (s) => s.location.state.offerPhone === true });
	const [phone, setPhone] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	if (!offered) {
		return null;
	}

	function dismiss() {
		return navigate({ to: ".", state: {}, replace: true, resetScroll: false });
	}

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		if (!isValidPhone(phone)) {
			setError(t("detail.phoneOffer.invalid"));
			return;
		}
		setError(null);
		setSaving(true);
		try {
			await sharePhoneFn({ data: phone });
			toast.success(t("detail.phoneOffer.saved"));
			await dismiss();
			await router.invalidate();
		} catch {
			toast.error(t("errors:generic"));
		} finally {
			setSaving(false);
		}
	}

	return (
		<form
			noValidate
			onSubmit={handleSubmit}
			data-testid="phone-offer"
			className="mb-4 rounded-lg border border-border bg-card p-4"
		>
			<h2 className="font-semibold">{t("detail.phoneOffer.heading")}</h2>
			<p className="mt-1 text-sm text-muted">{t("detail.phoneOffer.body")}</p>
			<label htmlFor="offer-phone" className="mt-3 mb-1 block text-sm font-medium">
				{t("detail.phoneOffer.label")}
			</label>
			<div className="flex flex-wrap gap-2">
				<Input
					id="offer-phone"
					{...errorProps("offer-phone", [error])}
					type="tel"
					autoComplete="tel"
					value={phone}
					onChange={(e) => setPhone(e.target.value)}
					placeholder="+358 40 123 4567"
					className="w-full sm:w-64"
				/>
				<Button type="submit" disabled={saving}>
					{t("detail.phoneOffer.save")}
				</Button>
				<Button variant="ghost" type="button" onClick={dismiss}>
					{t("detail.phoneOffer.dismiss")}
				</Button>
			</div>
			<FieldError id="offer-phone" errors={[error]} />
		</form>
	);
}
