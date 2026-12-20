import { useEffect, useState } from 'react'

import { api } from '../api.js'
import { formatArea, formatDateTime, formatPaise } from '../format.js'

function PendingListing({ listing, onReviewed }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function review(decision) {
    if (decision === 'reject' && !window.confirm(`Reject "${listing.title}"? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/admin/properties/${listing.id}/review`, {
        method: 'PATCH',
        body: { decision },
      })
      onReviewed(listing.id, decision)
    } catch (err) {
      // 409 = another admin reviewed it first.
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="review-item">
      <div>
        <span className="badge">{listing.property_type}</span>
        <h3>{listing.title}</h3>
        <p className="muted small">
          {listing.village}, {listing.district}, {listing.state} · {formatArea(listing.area_sqft)} ·{' '}
          {formatPaise(listing.asking_price_paise)} · seller #{listing.seller_id} · sent {formatDateTime(listing.created_at)}
        </p>
        <p>{listing.description}</p>
        <p className="muted small">
          Location: {listing.latitude}, {listing.longitude} ·{' '}
          <a
            href={`https://www.google.com/maps?q=${listing.latitude},${listing.longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            open map
          </a>
        </p>
        {error && <p className="alert">{error}</p>}
      </div>
      <div className="review-buttons">
        <button type="button" className="button" disabled={busy} onClick={() => review('approve')}>
          Approve
        </button>
        <button type="button" className="button button-danger" disabled={busy} onClick={() => review('reject')}>
          Reject
        </button>
      </div>
    </li>
  )
}

export function AdminReviewPage() {
  const [pending, setPending] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api('/api/admin/properties/pending')
      .then(setPending)
      .catch((err) => setError(err.message))
  }, [])

  function handleReviewed(id, decision) {
    const title = pending.find((p) => p.id === id)?.title
    setPending(pending.filter((p) => p.id !== id))
    setNotice(`"${title}" was ${decision === 'approve' ? 'approved' : 'rejected'}.`)
  }

  return (
    <section>
      <div className="page-title">
        <h1>Listings to review</h1>
        <p className="muted">Oldest first. Approved land appears in the public listings straight away.</p>
      </div>
      {notice && <p className="notice">{notice}</p>}
      {error && <p className="alert">{error}</p>}
      {!error && pending === null && <p className="muted">Loading…</p>}
      {pending?.length === 0 && (
        <div className="empty">
          <p>Nothing to review. 🎉</p>
        </div>
      )}
      {pending?.length > 0 && (
        <ul className="row-list">
          {pending.map((p) => (
            <PendingListing key={p.id} listing={p} onReviewed={handleReviewed} />
          ))}
        </ul>
      )}
    </section>
  )
}
