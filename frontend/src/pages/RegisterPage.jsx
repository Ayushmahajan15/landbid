import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'

import { useAuth } from '../auth/AuthContext.js'

export function RegisterPage() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'buyer' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await register(form)
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="form-page">
      <h1>Create an account</h1>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Full name
          <input required minLength={2} maxLength={100} value={form.name} onChange={update('name')} />
        </label>
        <label>
          Email
          <input type="email" autoComplete="email" required value={form.email} onChange={update('email')} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={form.password}
            onChange={update('password')}
          />
          <span className="hint">At least 8 characters.</span>
        </label>
        <fieldset className="choice">
          <legend>I want to</legend>
          <label>
            <input type="radio" name="role" value="buyer" checked={form.role === 'buyer'} onChange={update('role')} />
            Buy land
          </label>
          <label>
            <input type="radio" name="role" value="seller" checked={form.role === 'seller'} onChange={update('role')} />
            Sell land
          </label>
        </fieldset>
        {error && <p className="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Creating account…' : 'Sign up'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </section>
  )
}
