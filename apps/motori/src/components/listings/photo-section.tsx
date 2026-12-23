import { ChevronLeft, ChevronRight, Star, X } from "lucide-react";
import { errorProps, FieldError } from "~/components/listings/sections/shared-fields";
import type { useImageUpload } from "~/components/listings/use-image-upload";
import { useTranslation } from "~/lib/i18n";

interface PhotoSectionProps {
	images: ReturnType<typeof useImageUpload>;
	/** Shown once the seller has tried to publish without a photo. */
	missingError: string | undefined;
}

export function PhotoSection({ images, missingError }: PhotoSectionProps) {
	const { t } = useTranslation("listings");
	return (
		<section className="rounded-lg border border-border bg-card p-4 sm:p-6">
			<h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
				{t("form.sections.images")}{" "}
				<span className="font-normal text-muted">
					({images.totalImages}/{images.maxImages})
				</span>
			</h2>

			{images.items.length > 0 && (
				<>
					<p className="mb-2 text-xs text-muted">{t("form.images.coverHint")}</p>
					<div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
						{images.items.map((item, i) => {
							const src = item.kind === "existing" ? item.url : item.preview;
							const isCover = i === 0;
							const isLast = i === images.items.length - 1;
							return (
								<div
									key={item.key}
									data-testid="listing-image-preview"
									className={`relative aspect-square overflow-hidden rounded-lg bg-muted-light ${isCover ? "ring-2 ring-foreground" : ""}`}
								>
									<img src={src} alt="" className="h-full w-full object-cover" />
									{isCover && (
										<span className="absolute left-1 top-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
											{t("form.images.coverBadge")}
										</span>
									)}
									<button
										type="button"
										onClick={() => images.removeItem(item.key)}
										className="absolute right-1 top-1 rounded-full bg-black/60 p-1.5 text-white"
										aria-label={t("form.images.removeImageAriaLabel")}
									>
										<X className="h-3 w-3" />
									</button>
									<div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
										<button
											type="button"
											onClick={() => images.moveItem(item.key, -1)}
											disabled={isCover}
											className="rounded-full bg-black/60 p-1.5 text-white disabled:opacity-30"
											aria-label={t("form.images.moveLeftAriaLabel")}
										>
											<ChevronLeft className="h-3 w-3" />
										</button>
										{!isCover && (
											<button
												type="button"
												onClick={() => images.setAsCover(item.key)}
												className="rounded-full bg-black/60 p-1.5 text-white"
												aria-label={t("form.images.setCoverAriaLabel")}
											>
												<Star className="h-3 w-3" />
											</button>
										)}
										<button
											type="button"
											onClick={() => images.moveItem(item.key, 1)}
											disabled={isLast}
											className="rounded-full bg-black/60 p-1.5 text-white disabled:opacity-30"
											aria-label={t("form.images.moveRightAriaLabel")}
										>
											<ChevronRight className="h-3 w-3" />
										</button>
									</div>
								</div>
							);
						})}
					</div>
				</>
			)}

			{images.canAddMore ? (
				// `relative` keeps the visually hidden input here, so focusing it scrolls to this box.
				<label
					onDragOver={(e) => e.preventDefault()}
					onDrop={images.handleFileDrop}
					className="relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-foreground hover:bg-muted-light/50"
				>
					<svg
						className="h-8 w-8 text-muted"
						fill="none"
						stroke="currentColor"
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<path
							strokeLinecap="round"
							strokeLinejoin="round"
							strokeWidth={1.5}
							d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
						/>
					</svg>
					<span className="text-sm text-muted">
						{t("form.images.addImages")}{" "}
						<span className="text-foreground">{t("form.images.dragHere")}</span>
					</span>
					<span className="text-xs text-muted">{t("form.images.fileConstraints")}</span>
					<input
						type="file"
						accept="image/jpeg,image/png,image/webp"
						multiple
						{...errorProps("listing-images", [missingError])}
						onChange={images.handleFileSelect}
						className="sr-only"
						aria-label={t("form.images.addImages")}
						data-testid="listing-image-input"
					/>
				</label>
			) : null}
			<FieldError id="listing-images" errors={[missingError]} />

			{!!images.imageError && (
				<p role="alert" className="mt-2 text-sm text-destructive">
					{images.imageError}
				</p>
			)}
		</section>
	);
}
