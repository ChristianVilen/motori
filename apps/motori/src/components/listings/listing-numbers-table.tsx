import { formatNumber } from "~/lib/i18n";
import type { ListingNumbers } from "~/lib/listing-numbers.server";

interface ListingNumbersTableProps {
	numbers: ListingNumbers;
	caption: string;
	periods: [week: string, month: string, total: string];
	labels: Record<keyof ListingNumbers, string>;
	locale: string;
	className: string;
}

const KEYS = ["views", "phoneViews", "conversations"] as const;

export function ListingNumbersTable({
	numbers,
	caption,
	periods,
	labels,
	locale,
	className,
}: ListingNumbersTableProps) {
	return (
		<table data-testid="listing-numbers" className={`w-full text-right tabular-nums ${className}`}>
			<caption className="sr-only">{caption}</caption>
			<thead>
				<tr className="text-muted">
					<td />
					{periods.map((period) => (
						<th key={period} scope="col" className="py-1 pl-3 font-normal whitespace-nowrap">
							{period}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{KEYS.map((key) => (
					<tr key={key} className="border-t border-border">
						<th scope="row" className="py-1 text-left font-normal text-muted">
							{labels[key]}
						</th>
						{periods.map((period, i) => (
							<td key={period} className="py-1 pl-3 font-medium text-foreground">
								{formatNumber(numbers[key][i], locale)}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}
