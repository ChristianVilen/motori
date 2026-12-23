// A make or model the seller types in is only a name until the listing is published: creating
// the row needs a verified account, which a signed-out seller gets at the end of the form.
const PREFIX = "new:";

export function pendingId(name: string): string {
	return `${PREFIX}${name}`;
}

export function pendingName(id: string | null): string | null {
	return id?.startsWith(PREFIX) ? id.slice(PREFIX.length) : null;
}
