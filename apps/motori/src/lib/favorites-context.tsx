import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { getFavoriteIdsFn, toggleFavoriteFn } from "~/lib/favorites-fns";

interface FavoritesContextValue {
	count: number;
	isFavorite: (listingId: string) => boolean;
	toggle: (listingId: string) => boolean;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function useFavorites(): FavoritesContextValue {
	const ctx = useContext(FavoritesContext);
	if (!ctx) {
		throw new Error("useFavorites must be used inside FavoritesProvider");
	}
	return ctx;
}

interface FavoritesProviderProps {
	userId: string | undefined;
	onRequireLogin: () => void;
	children: ReactNode;
}

export function FavoritesProvider({ userId, onRequireLogin, children }: FavoritesProviderProps) {
	const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
	const [idsOwner, setIdsOwner] = useState(userId);

	// During render and not in the effect, so that the previous user's favourites are never painted.
	if (idsOwner !== userId) {
		setIdsOwner(userId);
		setIds(new Set());
	}

	useEffect(() => {
		if (!userId) {
			return;
		}
		let cancelled = false;
		getFavoriteIdsFn().then((list) => {
			if (!cancelled) {
				setIds(new Set(list));
			}
		});
		return () => {
			cancelled = true;
		};
	}, [userId]);

	const isFavorite = useCallback((listingId: string) => ids.has(listingId), [ids]);

	const toggle = useCallback(
		(listingId: string) => {
			if (!userId) {
				onRequireLogin();
				return false;
			}
			// Optimistic flip; revert if the server disagrees or fails.
			setIds((prev) => {
				const next = new Set(prev);
				if (next.has(listingId)) {
					next.delete(listingId);
				} else {
					next.add(listingId);
				}
				return next;
			});
			toggleFavoriteFn({ data: { listingId } }).then(
				({ favorited }) => {
					setIds((prev) => {
						if (prev.has(listingId) === favorited) {
							return prev;
						}
						const next = new Set(prev);
						if (favorited) {
							next.add(listingId);
						} else {
							next.delete(listingId);
						}
						return next;
					});
				},
				() => {
					setIds((prev) => {
						const next = new Set(prev);
						if (next.has(listingId)) {
							next.delete(listingId);
						} else {
							next.add(listingId);
						}
						return next;
					});
				},
			);
			return true;
		},
		[userId, onRequireLogin],
	);

	return (
		<FavoritesContext.Provider value={{ count: ids.size, isFavorite, toggle }}>
			{children}
		</FavoritesContext.Provider>
	);
}
