import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { api } from '../api.js'
import { PropertyCard } from '../components/PropertyCard.jsx'

export function HomePage() {
  const [properties, setProperties] = useState(null) // null = still loading
  const [error, setError] = useState('')

  useEffect(() => {
    api('/api/properties')
      .then(setProperties)
      .catch((err) => setError(err.message))
  }, [])

  return (
    <section>
      <div className="page-title">
        <h1>Land for sale</h1>
        <p className="muted">Approved listings. Every listing is checked by an admin first.</p>
      </div>

      {error && <p className="alert">{error}</p>}
      {!error && properties === null && <p className="muted">Loading listings…</p>}
      {properties?.length === 0 && (
        <div className="empty">
          <p>No listings right now.</p>
          <p className="muted">
            Land that is being auctioned right now is on the <Link to="/auctions">auctions page</Link>.
          </p>
        </div>
      )}
      {properties?.length > 0 && (
        <div className="grid">
          {properties.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      )}
    </section>
  )
}
