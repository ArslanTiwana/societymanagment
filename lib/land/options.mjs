export const kinds = ['Plot', 'Parcel', 'Boundary', 'Road', 'Park', 'Water', 'Facility', 'Zone', 'Label']
export const lines = ['Road']
export const docTypes = ['Master plan', 'Survey', 'Acquisition', 'Ownership', 'Dispute']
export const formats = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
export const chunkSize = 768 * 1024
export const maxBytes = 32 * 1024 * 1024
export const levels = ['Phase', 'Sector', 'Block', 'Street', 'Property']
export const styles = ['Standard', 'Blueprint', 'Paper']
export const statusKeys = [
  'Occupied',
  'Partial',
  'Construction',
  'Vacant',
  'Unoccupied',
  'Commercial',
  'Other',
]
export const defaults = {
  style: 'Standard',
  hidden: ['Parcel'],
  labels: true,
  footprints: true,
  overlay: true,
  opacity: 65,
}
export const registration = { x: 600, y: 400, scale: 1, angle: 0, page: 1 }
export const rowTitle = (p) => p.mouza + ', Khasra ' + p.khasra
export const shapeLabel = (f, properties, parcels) =>
  properties.get(f.property)?.address || parcels.get(f.parcel)?.label || f.name
export function bounds(points) {
  let a = Infinity,
    b = Infinity,
    c = -Infinity,
    d = -Infinity
  for (const [x, y] of points) {
    a = Math.min(a, x)
    b = Math.min(b, y)
    c = Math.max(c, x)
    d = Math.max(d, y)
  }
  return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b }
}
export function simplePolygon(points) {
  const turn = ([x, y], [a, b], [c, d]) => (a - x) * (d - y) - (b - y) * (c - x)
  const between = (a, b, c) => Math.min(a, b) <= c && c <= Math.max(a, b)
  const on = (a, b, c) => !turn(a, b, c) && between(a[0], b[0], c[0]) && between(a[1], b[1], c[1])
  const n = points.length
  let area = 0
  for (let i = 0; i < n; i++) {
    const a = points[i],
      b = points[(i + 1) % n]
    area += a[0] * b[1] - b[0] * a[1]
    for (let k = i + 2; k < n; k++) {
      if (i === 0 && k === n - 1) continue
      const c = points[k],
        d = points[(k + 1) % n]
      if (
        on(a, b, c) ||
        on(a, b, d) ||
        on(c, d, a) ||
        on(c, d, b) ||
        (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0)
      )
        return false
    }
  }
  return Math.abs(area) > 1
}
