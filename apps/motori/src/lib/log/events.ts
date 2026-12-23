export const EVENTS = {
	account: {
		deleted: "account.deleted",
		business_saved: "account.business_saved",
		business_removed: "account.business_removed",
	},
	auth: {
		login_success: "auth.login.success",
		login_failure: "auth.login.failure",
		signup: "auth.signup",
		logout: "auth.logout",
	},
	listing: {
		created: "listing.created",
		created_by_admin: "listing.created_by_admin",
		updated: "listing.updated",
		deleted: "listing.deleted",
		contact_revealed: "listing.contact_revealed",
	},
	image: {
		uploaded: "image.uploaded",
		upload_failed: "image.upload_failed",
	},
	// Mirrored as inlined literals in packages/server/src/email.ts — keep in sync.
	email: {
		sent: "email.sent",
		failed: "email.failed",
	},
	notification: {
		expiry_warning_sent: "notification.expiry_warning.sent",
		expiry_warning_skipped: "notification.expiry_warning.skipped",
		search_alert_sent: "notification.search_alert.sent",
		search_alert_failed: "notification.search_alert.failed",
		search_alerts_unsubscribed: "notification.search_alerts.unsubscribed",
	},
} as const;

export type EventName =
	| (typeof EVENTS.account)[keyof typeof EVENTS.account]
	| (typeof EVENTS.auth)[keyof typeof EVENTS.auth]
	| (typeof EVENTS.listing)[keyof typeof EVENTS.listing]
	| (typeof EVENTS.image)[keyof typeof EVENTS.image]
	| (typeof EVENTS.email)[keyof typeof EVENTS.email]
	| (typeof EVENTS.notification)[keyof typeof EVENTS.notification];
