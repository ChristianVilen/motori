export default {
	verification: {
		subject: "Vahvista sähköpostiosoitteesi — Motori",
		greeting: "Hei,",
		body: "Vahvista sähköpostiosoitteesi tästä linkistä:",
		expiry: "Linkki vanhenee 24 tunnissa.",
	},
	signInCode: {
		subject: "Kirjautumiskoodisi — Motori",
		greeting: "Hei,",
		body: "Tässä on kertakäyttöinen koodisi Motoriin:",
		expiry: "Koodi vanhenee 10 minuutissa. Jos et pyytänyt koodia, voit ohittaa tämän viestin.",
	},
	listingExpiry: {
		subject: "Ilmoituksesi vanhenee pian — Motori",
		greeting: "Hei {{name}},",
		body: 'Ilmoituksesi "{{title}}" vanhenee {{days}} päivän kuluttua.',
		cta: "Voit jatkaa ilmoituksen voimassaoloa Omat ilmoitukset -sivulla:",
	},
	passwordReset: {
		subject: "Vaihda salasanasi — Motori",
		greeting: "Hei,",
		body: "Vaihda salasanasi tästä linkistä:",
		expiry: "Linkki vanhenee tunnin kuluttua.",
	},
	newMessage: {
		subject: 'Uusi viesti ilmoituksesta "{{title}}"',
		intro: 'Sait uuden viestin ilmoituksesta "{{title}}":',
		cta: "Avaa keskustelu Motorissa:",
	},
} as const;
