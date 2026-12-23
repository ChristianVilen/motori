import { Button } from "@motori/ui/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { SITE_NAME } from "~/lib/constants";
import { useTranslation } from "~/lib/i18n";
import { z } from "~/lib/zod";

const searchSchema = z.object({
	token: z.string().optional().catch(undefined),
	result: z.enum(["done", "invalid"]).optional().catch(undefined),
});

export const Route = createFileRoute("/lopeta-sahkopostit")({
	validateSearch: searchSchema,
	head: () => ({
		meta: [{ title: `Lopeta sähköpostit — ${SITE_NAME}` }, { name: "robots", content: "noindex" }],
	}),
	// The address holds the token. A meta tag is too late: the stylesheets load before it applies.
	headers: () => ({ "Referrer-Policy": "no-referrer" }),
	component: UnsubscribePage,
});

function UnsubscribePage() {
	const { token, result } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { t } = useTranslation("profile");
	const [failed, setFailed] = useState(false);
	const view = result ?? (token ? "ready" : "invalid");
	const action = `/api/unsubscribe?token=${encodeURIComponent(token ?? "")}`;

	const send = useCallback(async () => {
		setFailed(false);
		try {
			const response = await fetch(action, { method: "POST" });
			if (!response.ok && response.status !== 400) {
				throw new Error(`Unsubscribe failed (${response.status})`);
			}
			// Drops the token, so that Back or a reload cannot turn the emails off again later.
			await navigate({ search: { result: response.ok ? "done" : "invalid" }, replace: true });
		} catch {
			setFailed(true);
		}
	}, [action, navigate]);

	// Mail scanners open links, so loading the page must not be enough. Only a browser gets here.
	useEffect(() => {
		if (token) {
			void send();
		}
	}, [token, send]);

	return (
		<div className="mx-auto flex min-h-[65dvh] max-w-xl items-center justify-center px-4 py-10">
			<div className="w-full max-w-md space-y-6 rounded-sheet border border-border bg-card p-5 text-center sm:p-8">
				<div aria-live="polite" className="space-y-2">
					<h1 className="text-2xl font-bold text-primary">{t(`unsubscribe.${view}.heading`)}</h1>
					<p className="text-sm text-muted">{t(`unsubscribe.${view}.body`)}</p>
					{failed ? (
						<p className="text-sm font-medium text-destructive">{t("unsubscribe.failed")}</p>
					) : null}
				</div>
				{view === "ready" ? (
					<form
						method="post"
						action={`${action}&form=1`}
						onSubmit={(e) => {
							e.preventDefault();
							void send();
						}}
					>
						<Button type="submit" className="w-full">
							{t("unsubscribe.submit")}
						</Button>
					</form>
				) : (
					<Button asChild variant="outline" className="w-full">
						<Link to="/omat/haut">{t("unsubscribe.savedSearches")}</Link>
					</Button>
				)}
			</div>
		</div>
	);
}
