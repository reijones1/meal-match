const PRICE_LEVEL_LABELS = {
  FREE: 'Free',
  INEXPENSIVE: '£',
  MODERATE: '££',
  EXPENSIVE: '£££',
  VERY_EXPENSIVE: '££££',
}

function moneyToNumber(money) {
  if (!money) return null
  return Number(money.units ?? 0) + Number(money.nanos ?? 0) / 1e9
}

function formatMoney(money) {
  const amount = moneyToNumber(money)
  if (amount == null) return null
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency: money.currencyCode || 'GBP',
      maximumFractionDigits: 0,
    }).format(amount)
  } catch {
    return `£${Math.round(amount)}`
  }
}

const PRICE_LEVEL_ORDER = { FREE: 0, INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 }
// The same steps for places with a price range (per person) but no level, going by the middle of the range. They
// match the levels Google gave real London places: £10–20 is a £, £20–30 is a ££, £30–60 is a £££.
const RANGE_STEPS = [[20, 1], [40, 2], [70, 3]]
// Roughly the middle of each level, for places with a level but no range.
const USUAL_PRICE = [0, 15, 25, 45, 80]

// Where a place comes when sorting by price, lowest first: its level, then the middle of its price range, so £1–10
// comes before £10–20 though both are a £. Null if Google has no price for it.
export function priceRank({ priceLevel, priceRange }) {
  const start = moneyToNumber(priceRange?.startPrice)
  const end = moneyToNumber(priceRange?.endPrice)
  const middle = start == null && end == null ? null : ((start ?? end) + (end ?? start)) / 2
  const level = PRICE_LEVEL_ORDER[priceLevel] ?? (middle == null ? null : (RANGE_STEPS.find(([limit]) => middle <= limit)?.[1] ?? 4))
  return level == null ? null : level * 1000 + Math.min(middle ?? USUAL_PRICE[level], 999)
}

// priceLevel is a coarse £ tier; priceRange is an actual price range Google sometimes
// has on file even when it hasn't assigned a tier, so it's the fallback, not the primary source.
export function formatPrice(priceLevel, priceRange) {
  const tierLabel = PRICE_LEVEL_LABELS[priceLevel]
  if (tierLabel) return tierLabel

  if (priceRange) {
    const start = formatMoney(priceRange.startPrice)
    const end = formatMoney(priceRange.endPrice)
    if (start && end) return `${start}–${end}`
    if (start) return `${start}+`
  }

  return 'Price not available'
}
