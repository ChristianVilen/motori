import { createServerFn } from "@tanstack/react-start";
import { db } from "~/lib/db/index";
import { protectedMutation } from "~/lib/middleware";
import { slugify } from "~/lib/slug";

type MakeRow = { id: string; name: string; slug: string };
let makesCache: { data: MakeRow[]; expiresAt: number } | null = null;
const MAKES_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export function invalidateMakesCache() {
	makesCache = null;
}

export const getMakes = createServerFn({ method: "GET" }).handler(() => {
	if (makesCache && Date.now() < makesCache.expiresAt) {
		return makesCache.data;
	}
	return db
		.selectFrom("motorcycle_make")
		.select(["id", "name", "slug"])
		.orderBy("name", "asc")
		.execute()
		.then((rows) => {
			makesCache = { data: rows, expiresAt: Date.now() + MAKES_CACHE_TTL };
			return rows;
		});
});

export const getModels = createServerFn({ method: "GET" })
	.validator((makeId: string) => makeId)
	.handler(({ data: makeId }) => {
		return db
			.selectFrom("motorcycle_model")
			.select(["id", "name"])
			.where("make_id", "=", makeId)
			.orderBy("name", "asc")
			.execute();
	});

const MAX_NAME_LENGTH = 100;

export const createMake = createServerFn({ method: "POST" })
	.middleware(protectedMutation("create-make", 10, 60))
	.validator((name: string) => name)
	.handler(async ({ data: name }) => {
		const trimmedName = name.trim();
		if (trimmedName.length === 0 || trimmedName.length > MAX_NAME_LENGTH) {
			throw new Error("Merkin nimi on liian pitkä tai tyhjä");
		}
		const result = await db
			.insertInto("motorcycle_make")
			.values({ id: crypto.randomUUID(), name: trimmedName, slug: slugify(trimmedName) })
			// Another seller may have added the same make since this form was opened.
			.onConflict((oc) => oc.column("slug").doUpdateSet({ slug: (eb) => eb.ref("excluded.slug") }))
			.returningAll()
			.executeTakeFirstOrThrow();
		makesCache = null;
		return result;
	});

export const createModel = createServerFn({ method: "POST" })
	.middleware(protectedMutation("create-model", 10, 60))
	.validator((data: { makeId: string; name: string }) => data)
	.handler(async ({ data }) => {
		const trimmedName = data.name.trim();
		if (trimmedName.length === 0 || trimmedName.length > MAX_NAME_LENGTH) {
			throw new Error("Mallin nimi on liian pitkä tai tyhjä");
		}
		return db
			.insertInto("motorcycle_model")
			.values({ id: crypto.randomUUID(), make_id: data.makeId, name: trimmedName })
			.returningAll()
			.executeTakeFirstOrThrow();
	});
