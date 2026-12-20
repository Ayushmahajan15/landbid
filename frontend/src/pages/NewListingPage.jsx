import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { api } from '../api.js'
import { rupeesToPaise } from '../format.js'

const EMPTY = {
  title: '',
  description: '',
  property_type: 'agricultural',
  area_sqft: '',
  asking_price_rupees: '',
  village: '',
  district: '',
  state: '',
  latitude: '',
  longitude: '',
}

export function NewListingPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { asking_price_rupees, ...rest } = form
    try {
      await api('/api/properties', {
        method: 'POST',
        body: {
          ...rest,
          area_sqft: Number(form.area_sqft),
          asking_price_paise: rupeesToPaise(asking_price_rupees),
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        },
      })
      navigate('/sell', { state: { notice: 'Listing sent for review. An admin will check it soon.' } })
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
      <h1>New listing</h1>
      <p className="muted">An admin checks every listing before buyers can see it.</p>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Title
          <input required minLength={5} maxLength={150} value={form.title} onChange={update('title')} />
        </label>
        <label>
          Description
          <textarea
            required
            minLength={10}
            maxLength={5000}
            rows={4}
            value={form.description}
            onChange={update('description')}
          />
        </label>
        <div className="form-row">
          <label>
            Land type
            <select value={form.property_type} onChange={update('property_type')}>
              <option value="agricultural">Agricultural</option>
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
              <option value="industrial">Industrial</option>
            </select>
          </label>
          <label>
            Area (sq ft)
            <input type="number" required min={1} step={1} value={form.area_sqft} onChange={update('area_sqft')} />
          </label>
        </div>
        <label>
          Asking price (₹)
          <input
            type="number"
            required
            min={1}
            step="0.01"
            value={form.asking_price_rupees}
            onChange={update('asking_price_rupees')}
          />
        </label>
        <div className="form-row form-row-3">
          <label>
            Village
            <input required minLength={2} maxLength={100} value={form.village} onChange={update('village')} />
          </label>
          <label>
            District
            <input required minLength={2} maxLength={100} value={form.district} onChange={update('district')} />
          </label>
          <label>
            State
            <input required minLength={2} maxLength={100} value={form.state} onChange={update('state')} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Latitude
            <input type="number" required min={-90} max={90} step="any" value={form.latitude} onChange={update('latitude')} />
          </label>
          <label>
            Longitude
            <input
              type="number"
              required
              min={-180}
              max={180}
              step="any"
              value={form.longitude}
              onChange={update('longitude')}
            />
          </label>
        </div>
        <p className="hint">Tip: right-click the land in Google Maps to copy its latitude and longitude.</p>
        {error && <p className="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Sending…' : 'Send for review'}
        </button>
      </form>
    </section>
  )
}
