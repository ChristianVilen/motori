// The unfinished listing, kept in this browser only. Every function swallows storage errors:
// with storage blocked, the form works without a draft.
import type { ListingCategory } from "~/lib/db/schema";
import type { ListingImageInput } from "~/lib/validators";

const DB_NAME = "motori-listing-draft";
const STORE = "draft";
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
// Some browsers leave the open request hanging instead of failing it.
const LOAD_TIMEOUT_MS = 1000;

export type DraftImage = ListingImageInput | { file: File };

export interface ListingDraft {
	category: ListingCategory;
	values: Record<string, unknown>;
	images: DraftImage[];
}

type StoredForm = Omit<ListingDraft, "images"> & { savedAt: number };

// WebKit can refuse to store a File, so photos are kept as plain bytes.
type StoredImage = ListingImageInput | { bytes: ArrayBuffer; name: string; type: string };

async function toStored(image: DraftImage): Promise<StoredImage> {
	if (!("file" in image)) {
		return image;
	}
	const { file } = image;
	return { bytes: await file.arrayBuffer(), name: file.name, type: file.type };
}

function fromStored(image: StoredImage): DraftImage {
	return "bytes" in image
		? { file: new File([image.bytes], image.name, { type: image.type }) }
		: image;
}

// Writes run one at a time: reading photo bytes is slow, and a late write must not
// overwrite a newer draft or bring back a deleted one.
let lastWrite: Promise<unknown> = Promise.resolve();

function enqueue(write: () => Promise<void>): Promise<boolean> {
	const result = lastWrite.then(write).then(
		() => true,
		() => false,
	);
	lastWrite = result;
	return result;
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function withStore<T>(
	mode: IDBTransactionMode,
	run: (store: IDBObjectStore) => T,
): Promise<T> {
	const db = await openDb();
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(STORE, mode);
			tx.onabort = () => reject(tx.error);
			const result = run(tx.objectStore(STORE));
			tx.oncomplete = () => resolve(result);
		});
	} finally {
		db.close();
	}
}

async function readDraft(): Promise<ListingDraft | null> {
	const [form, images] = await withStore("readonly", (store) => [
		store.get("form") as IDBRequest<StoredForm | undefined>,
		store.get("images") as IDBRequest<StoredImage[] | undefined>,
	]);
	const stored = form.result as StoredForm | undefined;
	if (!stored) {
		return null;
	}
	if (Date.now() - stored.savedAt > MAX_AGE_MS) {
		await deleteDraft();
		return null;
	}
	return {
		category: stored.category,
		values: stored.values,
		images: ((images.result as StoredImage[] | undefined) ?? []).map(fromStored),
	};
}

export function loadDraft(): Promise<ListingDraft | null> {
	return Promise.race([
		readDraft().catch(() => null),
		new Promise<null>((resolve) => setTimeout(() => resolve(null), LOAD_TIMEOUT_MS)),
	]);
}

/** Leave `images` out when they have not changed: photo files are slow to write. */
export function saveDraft(
	draft: Omit<ListingDraft, "images"> & { images?: DraftImage[] },
): Promise<boolean> {
	const { images, ...form } = draft;
	return enqueue(async () => {
		const stored = images && (await Promise.all(images.map(toStored)));
		await withStore("readwrite", (store) => {
			if (stored) {
				store.put(stored, "images");
			}
			store.put({ ...form, savedAt: Date.now() } satisfies StoredForm, "form");
		});
	});
}

export async function deleteDraft(): Promise<void> {
	await enqueue(() => withStore("readwrite", (store) => void store.clear()));
}
