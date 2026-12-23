import { createMiddleware } from "@tanstack/react-start";

export const visitMiddleware = createMiddleware({ type: "request" }).server(
	async ({ request, next }) => {
		const result = await next();
		const { status, headers } = result.response;
		const page = { request, status, contentType: headers.get("content-type") };
		// Not awaited: the page never waits for the statistics or fails because of them.
		void import("~/lib/visits.server")
			.then(({ recordVisit }) => recordVisit(page))
			.catch(async (err) => {
				const { log } = await import("~/lib/log");
				log.warn("visit not counted", { err });
			});
		return result;
	},
);
