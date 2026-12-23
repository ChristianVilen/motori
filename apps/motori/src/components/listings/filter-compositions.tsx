import {
	CcFilter,
	ConditionFilter,
	GearTypeFilter,
	KmMaxFilter,
	LicenseFilter,
	MakeFilter,
	PartCategoryFilter,
	PriceFilter,
	RegionFilter,
	SizeFilter,
	SortFilter,
	TypeFilter,
	YearFilter,
} from "./filter-controls";

export function AllFilters() {
	return (
		<>
			<RegionFilter />
			<ConditionFilter />
			<PriceFilter />
			<SortFilter queryDefault="newest" />
		</>
	);
}

export function SaleFilters() {
	return (
		<>
			<RegionFilter />
			<TypeFilter />
			<LicenseFilter />
			<PriceFilter />
			<MakeFilter />
			<YearFilter />
			<CcFilter />
			<ConditionFilter />
			<KmMaxFilter />
			<SortFilter />
		</>
	);
}

export function PartsFilters() {
	return (
		<>
			<RegionFilter />
			<PartCategoryFilter />
			<MakeFilter />
			<ConditionFilter />
			<PriceFilter />
			<SortFilter />
		</>
	);
}

export function GearFilters() {
	return (
		<>
			<RegionFilter />
			<GearTypeFilter />
			<SizeFilter />
			<ConditionFilter />
			<PriceFilter />
			<SortFilter />
		</>
	);
}
