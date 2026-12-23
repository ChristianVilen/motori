export default {
	verification: {
		subject: "Verify your email — Motori",
		greeting: "Hi,",
		body: "Click the link below to verify your email address:",
		expiry: "This link expires in 24 hours.",
	},
	signInCode: {
		subject: "Your sign-in code — Motori",
		greeting: "Hi,",
		body: "Here is your one-time code for Motori:",
		expiry: "The code expires in 10 minutes. If you did not ask for it, you can ignore this email.",
	},
	listingExpiry: {
		subject: "Your listing expires soon — Motori",
		greeting: "Hi {{name}},",
		body: 'Your listing "{{title}}" expires in {{days}} days.',
		cta: "You can renew it on your My listings page:",
	},
	passwordReset: {
		subject: "Reset your password — Motori",
		greeting: "Hi,",
		body: "Click the link below to reset your password:",
		expiry: "This link expires in one hour.",
	},
	newMessage: {
		subject: 'New message about "{{title}}"',
		intro: 'You have a new message about "{{title}}":',
		cta: "Open conversation on Motori:",
	},
	searchAlert: {
		subject_one: "{{count}} new listing in your saved searches — Motori",
		subject_other: "{{count}} new listings in your saved searches — Motori",
		intro_one: "{{count}} new listing matches your saved searches.",
		intro_other: "{{count}} new listings match your saved searches.",
		showAll: "Show all",
		reason: "You get this email because you saved a search on Motori.",
		manage: "Choose which searches send you email",
		unsubscribe: "Stop emails for all searches",
	},
} as const;
