// src/routes/taydenna-profiili.tsx

import { Button } from "@motori/ui/button";
import { Input } from "@motori/ui/input";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { TermsCheckbox } from "~/components/auth/terms-checkbox";
import { CitySelect } from "~/components/listings/city-select";
import { AppError } from "~/lib/errors";
import { useTranslation } from "~/lib/i18n";
import { csrfOnly } from "~/lib/middleware";
import { completeProfile, getProfileForEdit, mustAcceptTerms } from "~/lib/profile.server";
import { redirectPath } from "~/lib/redirect-path";
import { requireSessionOrRedirect, requireUserId } from "~/lib/session";
import { validateFinnishPhone } from "~/lib/validators";

const saveProfile = createServerFn({ method: "POST" })
	.middleware(csrfOnly())
	.validator(
		(data: { displayName: string; city: string; phone: string; termsAccepted: boolean }) => {
			const displayName = data.displayName.trim();
			if (!displayName) {
				throw new AppError("profile.display_name_required", { field: "displayName" });
			}
			const phone = validateFinnishPhone(data.phone);
			return {
				displayName,
				city: data.city.trim(),
				phone,
				termsAccepted: data.termsAccepted === true,
			};
		},
	)
	.handler(async ({ data }) => {
		const userId = await requireUserId();
		if (!data.termsAccepted && (await mustAcceptTerms(userId))) {
			throw new AppError("profile.terms_required", { field: "termsAccepted" });
		}
		await completeProfile(userId, data);
	});

const getProfileStart = createServerFn({ method: "GET" }).handler(async () => {
	const userId = await requireUserId();
	const [profile, askTerms] = await Promise.all([
		getProfileForEdit(userId),
		mustAcceptTerms(userId),
	]);
	return { profile, askTerms };
});

export const Route = createFileRoute("/taydenna-profiili")({
	validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
		redirect: redirectPath(search.redirect),
	}),
	loader: async ({ location }) => {
		const session = await requireSessionOrRedirect(location.href);
		return { session, ...(await getProfileStart()) };
	},
	component: CompleteProfilePage,
});

function CompleteProfilePage() {
	const { session, profile, askTerms } = Route.useLoaderData();
	const { redirect } = Route.useSearch();
	const [termsAccepted, setTermsAccepted] = useState(false);
	const navigate = useNavigate();
	const { t } = useTranslation("auth");
	const [displayName, setDisplayName] = useState(profile?.display_name ?? session.user.name ?? "");
	const [city, setCity] = useState(profile?.city ?? "");
	const [phone, setPhone] = useState(profile?.phone ?? "");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		try {
			await saveProfile({
				data: {
					displayName,
					city,
					phone,
					termsAccepted,
				},
			});
			navigate({ to: redirect ?? "/" });
		} catch {
			setError(t("completeProfile.errorGeneric"));
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="flex min-h-screen items-center justify-center bg-background px-4">
			<div className="w-full max-w-sm space-y-6">
				<div className="text-center">
					<h1 className="text-2xl font-bold text-primary">{t("completeProfile.heading")}</h1>
					<p className="mt-1 text-sm text-muted">{t("completeProfile.tagline")}</p>
				</div>

				<form onSubmit={handleSubmit} className="space-y-4 border-t border-border pt-5">
					<div className="space-y-2">
						<label htmlFor="displayName" className="text-sm font-medium text-foreground">
							{t("completeProfile.displayNameLabel")} <span className="text-destructive">*</span>
						</label>
						<Input
							id="displayName"
							required
							value={displayName}
							onChange={(e) => setDisplayName(e.target.value)}
							placeholder="Matti M."
						/>
					</div>

					<div className="space-y-2">
						<label htmlFor="city" className="text-sm font-medium text-foreground">
							{t("completeProfile.cityLabel")}
						</label>
						<CitySelect id="city" value={city} onChange={(newCity, _region) => setCity(newCity)} />
					</div>

					<div className="space-y-2">
						<label htmlFor="phone" className="text-sm font-medium text-foreground">
							{t("completeProfile.phoneLabel")}
						</label>
						<Input
							id="phone"
							type="tel"
							value={phone}
							onChange={(e) => setPhone(e.target.value)}
							placeholder="+358 40 123 4567"
						/>
					</div>

					{askTerms ? <TermsCheckbox checked={termsAccepted} onChange={setTermsAccepted} /> : null}

					<Button
						type="submit"
						data-page-primary
						variant="reflector"
						className="w-full"
						disabled={loading || !displayName.trim() || (askTerms && !termsAccepted)}
					>
						{loading ? t("completeProfile.submitLoading") : t("completeProfile.submitIdle")}
					</Button>

					{!!error && <p className="text-sm text-destructive">{error}</p>}
				</form>
			</div>
		</div>
	);
}
