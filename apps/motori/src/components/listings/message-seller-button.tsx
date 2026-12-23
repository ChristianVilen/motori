import { cn } from "@motori/ui/cn";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { parseAppError } from "~/lib/errors-client";
import { useTranslation } from "~/lib/i18n";
import { startConversation } from "~/lib/messages";

export function MessageSellerButton({
	listingId,
	className,
}: {
	listingId: string;
	className: string;
}) {
	const { t } = useTranslation("listings");
	const navigate = useNavigate();
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const [startingConversation, setStartingConversation] = useState(false);

	async function onClick() {
		setStartingConversation(true);
		try {
			const { conversationId } = await startConversation({ data: { listingId } });
			// navigate() resolves after the next route has loaded, so the button stays disabled until the page changes.
			await navigate({ to: "/viestit/$conversationId", params: { conversationId } });
		} catch (err) {
			if (parseAppError(err)?.code !== "messages.profile_required") {
				throw err;
			}
			await navigate({ to: "/taydenna-profiili", search: { redirect: pathname } });
		} finally {
			setStartingConversation(false);
		}
	}

	return (
		<button
			type="button"
			onClick={onClick}
			disabled={startingConversation}
			className={cn(className, "disabled:opacity-50")}
		>
			{t("detail.messageSeller")}
		</button>
	);
}
