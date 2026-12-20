import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api.js'
import { PHASE_LABELS, auctionPhase, formatDuration, useNow } from '../auction.js'
import { formatArea, formatPaise } from '../format.js'

function AuctionCard({ auction, now }) {
  const phase = auctionPhase(auction, now)
  const land = auction.listing
  const hasBids = auction.current_bid_paise !== null

  return (
    <Link to={`/auctions/${auction.id}`} className="card card-link">
      <div className="card-top">
        <span className={`phase phase-${phase}`}>{PHASE_LABELS[phase]}</span>
        <span className="muted">{formatArea(land.area_sqft)}</span>
      </div>
      <h3>{land.title}</h3>
      <p className="muted">
        {land.village}, {land.district}, {land.state}
      </p>
      <p className="muted small">{hasBids ? 'Current bid' : 'Starting price'}</p>
      <p className="price">
        {formatPaise(hasBids ? auction.current_bid_paise : auction.starting_price_paise)}
      </p>
      <p className="small">
        {phase === 'upcoming' && <>Starts in {formatDuration(Date.parse(auction.start_time) - now)}</>}
        {phase === 'live' && <>Ends in {formatDuration(Date.parse(auction.end_time) - now)}</>}
      </p>
    </Link>
  )
}

export function AuctionsPage() {
  const [auctions, setAuctions] = useState(null)
  const [error, setError] = useState('')
  const now = useNow()

  useEffect(() => {
    api('/api/auctions')
      .then(setAuctions)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <section>
      <div className="page-title">
        <h1>Auctions</h1>
        <p className="muted">Open auctions, ending soonest first. Bids update live on each auction page.</p>
      </div>

      {error && <p className="alert">{error}</p>}
      {!error && auctions === null && <p className="muted">Loading auctions…</p>}
      {auctions?.length === 0 && (
        <div className="empty">
          <p>No open auctions right now.</p>
        </div>
      )}
      {auctions?.length > 0 && (
        <div className="grid">
          {auctions.map((a) => (
            <AuctionCard key={a.id} auction={a} now={now} />
          ))}
        </div>
      )}
    </section>
  )
}
