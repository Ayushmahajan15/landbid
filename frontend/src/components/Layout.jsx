import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext.js'

export function Layout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    // Leave the page first: if we are on a protected page (e.g. /admin),
    // logging out first would make it redirect to /login instead.
    navigate('/')
    await logout()
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-row">
          <Link to="/" className="brand">
            Land<span>Bid</span>
          </Link>
          <nav className="nav">
            <NavLink to="/" end>
              Listings
            </NavLink>
            <NavLink to="/auctions">Auctions</NavLink>
            {user?.role === 'seller' && <NavLink to="/sell">My listings</NavLink>}
            {user?.role === 'admin' && <NavLink to="/admin">Review</NavLink>}
            {!loading && !user && (
              <>
                <NavLink to="/login">Log in</NavLink>
                <NavLink to="/register" className="button button-small">
                  Sign up
                </NavLink>
              </>
            )}
            {user && (
              <>
                <span className="who">
                  {user.name} <span className="badge">{user.role}</span>
                </span>
                <button type="button" className="link-button" onClick={handleLogout}>
                  Log out
                </button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="container page">
        <Outlet />
      </main>
    </>
  )
}
