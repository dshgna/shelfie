// What narrows the shelves: the summary's chips set `show` (to restock, expiring), and search
// does the rest. The filter row (Needs attention, Filter: Show, Where, Brand, Sort) was removed in
// the 28 Nov home page design; place, brand and sort stay at their defaults until it returns.

export type ShowFilter = 'all' | 'attention' | 'restock' | 'expiring'
export type SortOrder = 'name' | 'stock' | 'expiry'

export interface FilterState {
  show: ShowFilter
  /** A location, or 'all'. */
  place: string
  /** A brand, or 'all'. */
  brand: string
  sort: SortOrder
}

export const NO_FILTERS: FilterState = { show: 'all', place: 'all', brand: 'all', sort: 'name' }
