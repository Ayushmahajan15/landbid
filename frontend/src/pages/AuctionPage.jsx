import { useCallback, useEffect, useReducer, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { api } from '../api.js'
import {
  PHASE_LABELS,
  auctionPhase,
  formatDuration,
  nextMinimumBid,
  useAuctionLive,
  useNow,
} from '../auction.js'
import { useAuth } from '../auth/AuthContext.js'
import { formatArea, formatDateTime, formatPaise } from '../format.js'

// Highest first, and never the same bid twice (it can arrive both from our
// own POST response and from the WebSocket).
function addBid(bids, bid) {
  if (bids.some((b) => b.id === bid.id)) return bids
  return [bid, ...bids].sort((a, b) => b.amount_paise - a.amount_paise)
}

// All changes to the page's data go through here, so the order in which
// messages arrive cannot leave the page in a mixed-up state.
function reducer(state, action) {
  const { auction } = state
  switch (action.type) {
    case 'loaded':
      return { ...state, auction: action.auction, bids: action.bids, error: '' }
    case 'failed':
      return { ...state, error: action.error }
    case 'bids':
      return { ...state, bids: action.bids }
    case 'snapshot': {
      // A snapshot can be older than a bid we already received. Only use it
      // if it is at least as new (bids only ever go up).
      if (!auction) return state
      const m = action.message
      if ((m.current_bid_paise ?? -1) < (auction.current_bid_paise ?? -1)) return state
      return {
        ...state,
        auction: {
          ...auction,
          status: m.status,
          current_bid_paise: m.current_bid_paise,
          highest_bidder_id: m.highest_bidder_id,
        },
      }
    }
    case 'bid': {
      if (!auction) return state
      const bid = action.bid
      const isNewHighest = bid.amount_paise > (auction.current_bid_paise ?? -1)
      return {
        ...state,
        bids: addBid(state.bids, bid),
        auction: isNewHighest
          ? { ...auction, current_bid_paise: bid.amount_paise, highest_bidder_id: bid.bidder_id }
          : auction,
      }
    }
    case 'closed': {
      if (!auction) return state
      const m = action.message
      return {
        ...state,
        auction: {
          ...auction,
          status: 'completed',
          current_bid_paise: m.final_bid_paise,
          highest_bidder_id: m.winner_id,
        },
      }
    }
    default:
      return state
  }
}

function BidBox({ auction, phase, user, onBid }) {
  const minimum = nextMinimumBid(auction)
  const [rupees, setRupees] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  if (phase !== 'live') return null
  if (!user) {
    return (
      <p className="muted">
        <Link to="/login">Log in</Link> as a buyer to bid.
      </p>
    )
  }
  if (user.role !== 'buyer') return <p className="muted">Only buyer accounts can bid.</p>
  if (auction.highest_bidder_id === user.id) {
    return <p className="notice">You are the highest bidder. We will show it here if someone outbids you.</p>
  }

  async function placeBid(amountPaise) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const bid = await api(`/api/auctions/${auction.id}/bids`, {
        method: 'POST',
        body: { amount_paise: amountPaise },
      })
      onBid(bid)
      setRupees('')
      setNotice(`Your bid of ${formatPaise(bid.amount_paise)} is in.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function handleCustomBid(event) {
    event.preventDefault()
    // The input is in rupees; the API wants whole paise.
    placeBid(Math.round(Number(rupees) * 100))
  }

  return (
    <div className="bid-box">
      <button type="button" className="button button-wide" disabled={busy} onClick={() => placeBid(minimum)}>
        Bid {formatPaise(minimum)}
      </button>
      <form onSubmit={handleCustomBid} className="inline-form">
        <label className="sr-only" htmlFor="bid-amount">
          Your bid in rupees
        </label>
        <span className="prefix">₹</span>
        <input
          id="bid-amount"
          type="number"
          inputMode="numeric"
          min={minimum / 100}
          step="1"
          required
          placeholder={String(minimum / 100)}
          value={rupees}
          onChange={(e) => setRupees(e.target.value)}
        />
        <button type="submit" className="button button-secondary" disabled={busy}>
          Bid this amount
        </button>
      </form>
      <p className="hint">Minimum next bid: {formatPaise(minimum)}</p>
      {error && <p className="alert">{error}</p>}
      {notice && <p className="notice">{notice}</p>}
    </div>
  )
}

function Outcome({ auction, phase, user }) {
  if (phase === 'ending') return <p className="notice">Time is up. The result will appear in a few seconds.</p>
  if (phase !== 'closed') return null
  if (auction.highest_bidder_id === null) return <p className="notice">This auction ended with no bids.</p>
  const youWon = user && auction.highest_bidder_id === user.id
  return (
    <p className="notice notice-strong">
      {youWon ? 'You won this auction' : `Won by Bidder #${auction.highest_bidder_id}`} for{' '}
      {formatPaise(auction.current_bid_paise)}.
    </p>
  )
}

export function AuctionPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const now = useNow()
  const [state, dispatch] = useReducer(reducer, { auction: null, bids: [], error: '' })
  const { auction, bids, error } = state

  const loadBids = useCallback(
    () => api(`/api/auctions/${id}/bids`).then((list) => dispatch({ type: 'bids', bids: list })),
    [id],
  )

  useEffect(() => {
    Promise.all([api(`/api/auctions/${id}`), api(`/api/auctions/${id}/bids`)])
      .then(([a, b]) => dispatch({ type: 'loaded', auction: a, bids: b }))
      .catch((err) => dispatch({ type: 'failed', error: err.message }))
  }, [id])

  const handleMessage = useCallback(
    (message) => {
      if (message.type === 'snapshot') {
        dispatch({ type: 'snapshot', message })
        // After a (re)connect, reload the history in case we missed bids.
        loadBids().catch(() => {})
      } else if (message.type === 'bid') {
        dispatch({
          type: 'bid',
          bid: {
            id: message.bid_id,
            auction_id: message.auction_id,
            bidder_id: message.bidder_id,
            amount_paise: message.amount_paise,
            created_at: message.created_at,
          },
        })
      } else if (message.type === 'closed') {
        dispatch({ type: 'closed', message })
      }
    },
    [loadBids],
  )
  const connected = useAuctionLive(id, handleMessage)

  if (error) return <p className="alert">{error}</p>
  if (!auction) return <p className="muted">Loading auction…</p>

  const phase = auctionPhase(auction, now)
  const land = auction.listing
  const hasBids = auction.current_bid_paise !== null
  const bidderName = (bidderId) => (user && bidderId === user.id ? 'You' : `Bidder #${bidderId}`)

  return (
    <section>
      <p className="small">
        <Link to="/auctions">← All auctions</Link>
      </p>
      <div className="two-columns">
        <div>
          <div className="page-title">
            <span className="badge">{land.property_type}</span>
            <h1>{land.title}</h1>
            <p className="muted">
              {land.village}, {land.district}, {land.state} · {formatArea(land.area_sqft)}
            </p>
          </div>
          <p>{land.description}</p>

          <h2 className="section-heading">Bid history</h2>
          {bids.length === 0 ? (
            <p className="muted">No bids yet.</p>
          ) : (
            <ol className="bid-list">
              {bids.map((b) => (
                <li key={b.id} className={b.bidder_id === user?.id ? 'mine' : ''}>
                  <span className="bid-amount">{formatPaise(b.amount_paise)}</span>
                  <span>{bidderName(b.bidder_id)}</span>
                  <span className="muted small">{formatDateTime(b.created_at)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <aside className="panel">
          <div className="panel-top">
            <span className={`phase phase-${phase}`}>{PHASE_LABELS[phase]}</span>
            <span className={`connection ${connected ? 'on' : 'off'}`}>
              {connected ? 'Live updates on' : 'Reconnecting…'}
            </span>
          </div>
          <p className="muted small">{hasBids ? 'Current bid' : 'Starting price'}</p>
          <p className="big-price">
            {formatPaise(hasBids ? auction.current_bid_paise : auction.starting_price_paise)}
          </p>
          {hasBids && phase !== 'closed' && (
            <p className="small">Highest bidder: {bidderName(auction.highest_bidder_id)}</p>
          )}
          {phase === 'upcoming' && (
            <p className="countdown">Starts in {formatDuration(Date.parse(auction.start_time) - now)}</p>
          )}
          {phase === 'live' && (
            <p className="countdown">Ends in {formatDuration(Date.parse(auction.end_time) - now)}</p>
          )}
          <p className="muted small">
            Ends {formatDateTime(auction.end_time)} · Minimum increment {formatPaise(auction.min_increment_paise)}
          </p>
          <Outcome auction={auction} phase={phase} user={user} />
          <BidBox
            key={auction.highest_bidder_id ?? 'none'}
            auction={auction}
            phase={phase}
            user={user}
            onBid={(bid) => dispatch({ type: 'bid', bid })}
          />
        </aside>
      </div>
    </section>
  )
}
