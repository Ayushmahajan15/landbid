import { formatArea, formatPaise } from '../format.js'

export function PropertyCard({ property }) {
  return (
    <article className="card">
      <div className="card-top">
        <span className="badge">{property.property_type}</span>
        <span className="muted">{formatArea(property.area_sqft)}</span>
      </div>
      <h3>{property.title}</h3>
      <p className="muted">
        {property.village}, {property.district}, {property.state}
      </p>
      <p className="description">{property.description}</p>
      <p className="price">{formatPaise(property.asking_price_paise)}</p>
    </article>
  )
}
