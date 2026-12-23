import { type CronTask, runCronTasks } from "@motori/server/cron";
import { createFileRoute } from "@tanstack/react-router";
import { sql } from "kysely";
import { purgeRemovedListingImages } from "~/lib/listing-images.server";
import { log } from "~/lib/log";
import { sendListingExpiryWarnings } from "~/lib/notifications";
import { sendSavedSearchAlerts } from "~/lib/saved-search-alerts.server";
import { purgeOldStatistics } from "~/lib/statistics.server";

const TASKS: Record<string, CronTask> = {
	"purge-sessions": async () => {
		const { db } = await import("~/lib/db/index");
		const result = await db
			.deleteFrom("session")
			.where("expiresAt", "<", sql<Date>`now()`)
			.executeTakeFirst();
		const deleted = Number(result.numDeletedRows);
		log.info("cron: expired sessions purged", { deleted });
		return { deleted };
	},
	"notify-expiry": async () => {
		const sent = await sendListingExpiryWarnings();
		log.info("cron: expiry warnings complete", { sent });
		return { sent };
	},
	"saved-search-alerts": async () => {
		const sent = await sendSavedSearchAlerts();
		log.info("cron: saved search alerts complete", { sent });
		return { sent };
	},
	"purge-removed-listing-images": async () => {
		const result = await purgeRemovedListingImages();
		log.info("cron: removed listing images purged", result);
		return result;
	},
	"purge-old-statistics": async () => {
		const deleted = await purgeOldStatistics();
		log.info("cron: old statistics purged", deleted);
		return deleted;
	},
	"expire-listings": async () => {
		const { db } = await import("~/lib/db/index");
		const result = await db
			.updateTable("listing")
			.set({ status: "expired", updated_at: new Date() })
			.where("status", "=", "active")
			.where("expires_at", "<", sql<Date>`now()`)
			.executeTakeFirst();
		const expired = Number(result.numUpdatedRows);
		log.info("cron: listings expired", { expired });
		return { expired };
	},
};

export const Route = createFileRoute("/api/cron")({
	server: {
		handlers: {
			POST: ({ request }) => runCronTasks(request, TASKS, log),
		},
	},
});
