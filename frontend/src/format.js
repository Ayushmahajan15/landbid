// Money is stored in paise (1 rupee = 100 paise) as whole numbers.
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export const formatPaise = (paise) => rupees.format(paise / 100)

export const formatArea = (sqft) =>
  `${new Intl.NumberFormat('en-IN').format(sqft)} sq ft`

export const formatDateTime = (iso) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

// "500000" or "500000.50" typed in rupees -> whole paise for the API.
export const rupeesToPaise = (rupees) => Math.round(Number(rupees) * 100)

export const LISTING_STATUS_LABELS = {
  draft: 'Draft',
  pending_review: 'Waiting for review',
  active: 'Approved',
  under_auction: 'In auction',
  sold: 'Sold',
  inactive: 'Inactive',
  rejected: 'Rejected',
}
