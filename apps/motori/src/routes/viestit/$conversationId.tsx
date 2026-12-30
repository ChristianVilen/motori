import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Message } from "~/lib/db/schema";
import { useTranslation } from "~/lib/i18n";
import {
	getConversation,
	type LiveMessage,
	listMessages,
	markRead,
	mergeMessages,
	sendMessage,
} from "~/lib/messages";
import { motionAllowed } from "~/lib/motion";

export const Route = createFileRoute("/viestit/$conversationId")({
	loader: async ({ params }) => {
		const [conv, page] = await Promise.all([
			getConversation({ data: { conversationId: params.conversationId } }),
			listMessages({ data: { conversationId: params.conversationId } }),
		]);
		return { conv, loadedMessages: page.messages, hasMore: page.hasMore };
	},
	// Without this, the draft, live messages, and loaded older pages stay when the user selects another conversation.
	remountDeps: ({ params }) => params,
	component: ThreadPage,
});

function ThreadPage() {
	const params = Route.useParams();
	const { conv, loadedMessages, hasMore: loaderHasMore } = Route.useLoaderData();
	const [olderMessages, setOlderMessages] = useState<Message[]>([]);
	const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
	const [loadingOlder, setLoadingOlder] = useState(false);
	const [loadOlderError, setLoadOlderError] = useState(false);
	const [liveMessages, setLiveMessages] = useState<LiveMessage[]>([]);
	const hasMore = olderHasMore ?? loaderHasMore;
	const messages = mergeMessages(olderMessages, loadedMessages, liveMessages);
	const oldestId = mergeMessages(olderMessages, loadedMessages)[0]?.id;
	const newestId = messages.at(-1)?.id;
	const newestIsLive = liveMessages.some((m) => m.id === newestId);
	const newestReceivedId = messages.filter((m) => m.sender_id === conv.otherParty.id).at(-1)?.id;
	const router = useRouter();
	const [body, setBody] = useState("");
	const [sending, setSending] = useState(false);
	const scrollRef = useRef<HTMLDivElement | null>(null);
	const nearBottomRef = useRef(true);
	const loadingOlderRef = useRef(false);
	const loadOlderButtonRef = useRef<HTMLButtonElement | null>(null);
	const pendingFocusMessageIdRef = useRef<string | null>(null);
	const scrollAnchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
	const { t } = useTranslation("messages");

	const handleScroll = () => {
		const scrollEl = scrollRef.current;
		if (!scrollEl) {
			return;
		}
		nearBottomRef.current = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 80;
	};

	const markSeen = useCallback(
		async ({ reload = false } = {}) => {
			const { hadUnread } = await markRead({
				data: { conversationId: params.conversationId },
				// The number stays until the next message or visit. The conversation still works.
			}).catch(() => ({ hadUnread: false }));
			if (hadUnread || reload) {
				await router.invalidate();
			}
		},
		[params.conversationId, router],
	);

	// The server sends no email about a message while this connection is open, so a hidden page
	// must not have one.
	useEffect(() => {
		let es: EventSource | undefined;
		let openedBefore = false;
		const follow = () => {
			es?.close();
			es = undefined;
			if (document.visibilityState === "hidden") {
				return;
			}
			es = new EventSource(`/api/messages/stream/${params.conversationId}`);
			// Messages sent while there was no connection come from the loader. The first time,
			// markSeen finds them itself, because they are unread.
			es.onopen = () => {
				markSeen({ reload: openedBefore });
				openedBefore = true;
			};
			es.onmessage = (ev) => {
				const msg = JSON.parse(ev.data) as LiveMessage;
				setLiveMessages((prev) => [...prev, msg]);
			};
		};
		follow();
		document.addEventListener("visibilitychange", follow);
		return () => {
			document.removeEventListener("visibilitychange", follow);
			es?.close();
		};
	}, [params.conversationId, markSeen]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new message from the other party must be marked read too
	useEffect(() => {
		if (document.visibilityState === "visible") {
			markSeen();
		}
	}, [newestReceivedId, markSeen]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll down for each new message when near the bottom
	useLayoutEffect(() => {
		const scrollEl = scrollRef.current;
		if (!scrollEl || !nearBottomRef.current || scrollAnchorRef.current) {
			return;
		}
		scrollEl.scrollTo({
			top: scrollEl.scrollHeight,
			behavior: newestIsLive && motionAllowed() ? "smooth" : "instant",
		});
	}, [newestId, newestIsLive]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: restore scroll and focus after olderMessages renders
	useLayoutEffect(() => {
		const anchor = scrollAnchorRef.current;
		const scrollEl = scrollRef.current;
		if (!anchor || !scrollEl) {
			return;
		}
		scrollAnchorRef.current = null;
		scrollEl.scrollTop = anchor.scrollTop + (scrollEl.scrollHeight - anchor.scrollHeight);
		nearBottomRef.current = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 80;
		const focusId = pendingFocusMessageIdRef.current;
		if (focusId) {
			pendingFocusMessageIdRef.current = null;
			const target = scrollEl.querySelector<HTMLElement>(`[data-message-id="${focusId}"]`);
			target?.focus({ preventScroll: true });
		}
	}, [olderMessages]);

	const onLoadOlder = async () => {
		if (loadingOlderRef.current || !oldestId) {
			return;
		}
		loadingOlderRef.current = true;
		const loadedSnapshot = loadedMessages;
		setLoadingOlder(true);
		setLoadOlderError(false);
		try {
			const page = await listMessages({
				data: { conversationId: params.conversationId, beforeCursor: oldestId },
			});
			const scrollEl = scrollRef.current;
			scrollAnchorRef.current = scrollEl
				? { scrollHeight: scrollEl.scrollHeight, scrollTop: scrollEl.scrollTop }
				: null;
			if (
				!page.hasMore &&
				page.messages[0] &&
				document.activeElement === loadOlderButtonRef.current
			) {
				pendingFocusMessageIdRef.current = page.messages[0].id;
			}
			setOlderMessages((prev) => mergeMessages(page.messages, mergeMessages(prev, loadedSnapshot)));
			setOlderHasMore(page.hasMore);
		} catch {
			setLoadOlderError(true);
		} finally {
			loadingOlderRef.current = false;
			setLoadingOlder(false);
		}
	};

	const onSend = async () => {
		if (!body.trim() || sending || conv.readOnly) {
			return;
		}
		nearBottomRef.current = true;
		setSending(true);
		try {
			await sendMessage({ data: { conversationId: params.conversationId, body } });
			setBody("");
			void router.invalidate();
		} finally {
			setSending(false);
		}
	};

	const initials = conv.otherParty.displayName.charAt(0).toUpperCase();

	return (
		<div className="flex flex-col h-full">
			<header className="flex items-center gap-3 px-3 py-2.5 border-b border-border bg-card shrink-0">
				<Link
					to="/viestit"
					className="md:hidden flex items-center justify-center size-11 rounded-full text-muted hover:text-foreground hover:bg-muted-light transition-colors shrink-0"
					aria-label={t("thread.back")}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<path d="m15 18-6-6 6-6" />
					</svg>
				</Link>

				<div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center font-medium text-sm text-primary shrink-0">
					{initials}
				</div>
				<div className="min-w-0 flex-1">
					<h2 className="font-semibold text-sm text-foreground leading-tight truncate">
						{conv.otherParty.displayName}
					</h2>
					<p className="text-xs text-muted truncate">{conv.listing.title}</p>
				</div>
			</header>

			<p className="shrink-0 border-b border-border bg-muted-light px-4 py-2 text-xs leading-snug text-foreground">
				{t("thread.safety")}{" "}
				<Link to="/turvallinen-kauppa" className="font-semibold underline underline-offset-2">
					{t("thread.safetyLink")}
				</Link>
			</p>

			{/* Isolate scroll restoration per conversation so switching threads does not copy the previous thread's scrollTop. */}
			<div
				ref={scrollRef}
				data-testid="thread-scroll"
				data-scroll-restoration-id={`thread-${params.conversationId}`}
				onScroll={handleScroll}
				className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2 [overflow-anchor:none]"
			>
				{hasMore ? (
					<div className="flex flex-col items-center gap-1 pb-2">
						<button
							ref={loadOlderButtonRef}
							type="button"
							onClick={onLoadOlder}
							aria-disabled={loadingOlder}
							className="min-h-11 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted-light aria-disabled:opacity-50 transition-colors"
						>
							{loadingOlder ? t("thread.loadingOlder") : t("thread.loadOlder")}
						</button>
						{loadOlderError ? (
							<p role="alert" className="text-xs text-destructive">
								{t("thread.loadOlderError")}
							</p>
						) : null}
					</div>
				) : null}
				<div role="log" aria-live="polite" aria-label={t("thread.logLabel")} className="space-y-2">
					{messages.map((m) => (
						<MessageBubble key={m.id} message={m} mine={m.sender_id !== conv.otherParty.id} />
					))}
				</div>
			</div>

			{conv.readOnly ? (
				<div className="px-4 py-3 border-t border-border text-xs text-muted bg-muted-light/50 text-center shrink-0">
					{t("thread.readOnly")}
				</div>
			) : (
				<div className="px-4 py-3 border-t border-border bg-card flex gap-2 items-end shrink-0">
					<textarea
						value={body}
						onChange={(e) => setBody(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								onSend();
							}
						}}
						maxLength={4000}
						rows={2}
						aria-label={t("thread.composerLabel")}
						className="flex-1 resize-none rounded-xl border border-border bg-card px-3 py-2 text-base placeholder:text-muted transition-colors md:text-sm"
						placeholder={t("thread.placeholder")}
					/>
					<button
						type="button"
						data-page-primary
						onClick={onSend}
						disabled={sending}
						className="min-h-11 rounded-full bg-reflector px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-reflector-press disabled:opacity-50 transition-colors shrink-0"
					>
						{t("thread.send")}
					</button>
				</div>
			)}
		</div>
	);
}

function MessageBubble({ message, mine }: { message: Message; mine: boolean }) {
	return (
		<div
			data-message-id={message.id}
			tabIndex={-1}
			className={`flex focus:outline-none ${mine ? "justify-end" : "justify-start"}`}
		>
			<div
				className={`max-w-[75%] sm:max-w-[65%] px-4 py-2.5 text-sm leading-relaxed ${
					mine
						? "bg-primary text-primary-foreground rounded-2xl rounded-br-sm"
						: "border border-border bg-card text-foreground rounded-2xl rounded-bl-sm"
				}`}
			>
				<p className="whitespace-pre-wrap break-words">{message.body}</p>
			</div>
		</div>
	);
}
