import { Link, Navigate, useLocation } from 'react-router-dom'

import { useAuth } from './AuthContext.js'

// Wrap a page so only logged-in users with one of `roles` can see it.
// This only hides pages; the backend still checks every request itself.
export function RequireRole({ roles, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="muted">Loading…</p>
  if (!user) {
    // Remember where they wanted to go, so login can send them back there.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (!roles.includes(user.role)) {
    return (
      <section className="empty">
        <h1>No access</h1>
        <p className="muted">This page is for {roles.join(' or ')} accounts.</p>
        <p>
          <Link to="/">Back to listings</Link>
        </p>
      </section>
    )
  }
  return children
}
