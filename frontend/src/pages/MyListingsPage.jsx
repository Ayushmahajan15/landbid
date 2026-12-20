import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { api } from '../api.js'
import { LISTING_STATUS_LABELS, formatArea, formatDateTime, formatPaise } from '../format.js'

function ListingActions({ listing, auctionId }) {
  if (listing.status === 'active') {
    return (
      <Link to={`/sell/${listing.id}/auction`} className="button button-small">
        Start auction
      </Link>
    )
  }
  if (listing.status === 'under_auction' && auctionId) {
    return <Link to={`/auctions/${auctionId}`}>Watch auction →</Link>
  }
  return null
}

export function MyListingsPage() {
  const notice = useLocation().state?.notice
  const [listings, setListings] = useState(null)
  const [auctionByProperty, setAuctionByProperty] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api('/api/properties/mine'), api('/api/auctions')])
      .then(([mine, auctions]) => {
        setListings(mine)
        // Open auctions, keyed by the land they sell, for the "Watch" links.
        setAuctionByProperty(Object.fromEntries(auctions.map((a) => [a.property_id, a.id])))
      })
      .catch((err) => setError(err.message))
  }, [])

  return (
    <section>
      <div className="page-title title-row">
        <div>
          <h1>My listings</h1>
          <p className="muted">Approved listings can be put up for auction.</p>
        </div>
        <Link to="/sell/new" className="button">
          + New listing
        </Link>
      </div>

      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}
      {!error && listings === null && <p className="muted">Loading…</p>}
      {listings?.length === 0 && (
        <div className="empty">
          <p>You have no listings yet.</p>
        </div>
      )}
      {listings?.length > 0 && (
        <ul className="row-list">
          {listings.map((l) => (
            <li key={l.id}>
              <div>
                <h3>{l.title}</h3>
                <p className="muted small">
                  {l.village}, {l.district} · {formatArea(l.area_sqft)} · {formatPaise(l.asking_price_paise)} ·
                  added {formatDateTime(l.created_at)}
                </p>
              </div>
              <span className={`status status-${l.status}`}>{LISTING_STATUS_LABELS[l.status] ?? l.status}</span>
              <div className="row-actions">
                <ListingActions listing={l} auctionId={auctionByProperty[l.id]} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
