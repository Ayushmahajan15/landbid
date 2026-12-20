import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { api } from '../api.js'
import { formatArea, formatDateTime, formatPaise, rupeesToPaise } from '../format.js'

const DURATIONS = [
  { minutes: 10, label: '10 minutes (good for testing)' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 24 * 60, label: '1 day' },
  { minutes: 3 * 24 * 60, label: '3 days' },
  { minutes: 7 * 24 * 60, label: '7 days' },
]

// <input type="datetime-local"> wants local time as "2026-12-20T16:05".
function toLocalInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

// A sensible default step: 1% of the asking price, rounded to ₹1,000.
function defaultIncrementRupees(askingPaise) {
  return Math.max(1000, Math.round(askingPaise / 100 / 100 / 1000) * 1000)
}

export function StartAuctionPage() {
  const { propertyId } = useParams()
  const navigate = useNavigate()
  const [listing, setListing] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // Works because only approved (active) land can be auctioned, and
    // GET /api/properties/{id} returns approved land.
    api(`/api/properties/${propertyId}`)
      .then((p) => {
        setListing(p)
        setForm({
          starting_rupees: String(p.asking_price_paise / 100),
          increment_rupees: String(defaultIncrementRupees(p.asking_price_paise)),
          // Two minutes from now, so the start is not already in the past
          // by the time the form is sent.
          start: toLocalInputValue(new Date(Date.now() + 2 * 60 * 1000)),
          duration_minutes: '60',
        })
      })
      .catch((err) => setError(err.status === 404 ? 'This land is not approved, or is already in an auction.' : err.message))
  }, [propertyId])

  if (error && !listing) return <p className="alert">{error}</p>
  if (!listing || !form) return <p className="muted">Loading…</p>

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })
  // new Date("2026-12-20T16:05") reads it as local (IST) time; toISOString()
  // turns it into UTC with a "Z", which our backend accepts as timezone-aware.
  const start = new Date(form.start)
  const end = new Date(start.getTime() + Number(form.duration_minutes) * 60 * 1000)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const auction = await api('/api/auctions', {
        method: 'POST',
        body: {
          property_id: listing.id,
          starting_price_paise: rupeesToPaise(form.starting_rupees),
          min_increment_paise: rupeesToPaise(form.increment_rupees),
          start_time: start.toISOString(),
          end_time: end.toISOString(),
        },
      })
      navigate(`/auctions/${auction.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <section className="form-page form-page-wide">
      <p className="small">
        <Link to="/sell">← My listings</Link>
      </p>
      <h1>Start an auction</h1>
      <div className="card summary">
        <h3>{listing.title}</h3>
        <p className="muted small">
          {listing.village}, {listing.district} · {formatArea(listing.area_sqft)} · asking{' '}
          {formatPaise(listing.asking_price_paise)}
        </p>
      </div>
      <form onSubmit={handleSubmit} className="form">
        <div className="form-row">
          <label>
            Starting price (₹)
            <input type="number" required min={1} step="0.01" value={form.starting_rupees} onChange={update('starting_rupees')} />
            <span className="hint">The first bid must be at least this.</span>
          </label>
          <label>
            Minimum increment (₹)
            <input type="number" required min={1} step="0.01" value={form.increment_rupees} onChange={update('increment_rupees')} />
            <span className="hint">Each new bid must beat the last by this much.</span>
          </label>
        </div>
        <div className="form-row">
          <label>
            Starts at
            <input type="datetime-local" required value={form.start} onChange={update('start')} />
          </label>
          <label>
            Runs for
            <select value={form.duration_minutes} onChange={update('duration_minutes')}>
              {DURATIONS.map((d) => (
                <option key={d.minutes} value={d.minutes}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!Number.isNaN(end.getTime()) && <p className="hint">Ends {formatDateTime(end.toISOString())}.</p>}
        <p className="hint">Once you create the auction, the land moves from the public listings to the auctions page.</p>
        {error && <p className="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Starting…' : 'Start auction'}
        </button>
      </form>
    </section>
  )
}
