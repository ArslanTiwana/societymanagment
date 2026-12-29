import { ChevronLeft, ChevronRight } from 'lucide-react'
import { date } from '../kit'

const format = new Intl.NumberFormat('en-PK')
export const money = (value) => (value == null ? '—' : 'Rs ' + format.format(value))
export const day = (value) => (value ? date(value) : '—')
export const summary = (items, field) => items.reduce((total, item) => total + Number(item[field] || 0), 0)
export const contains = (q, ...values) => values.join(' ').toLowerCase().includes(q.trim().toLowerCase())
export const pageSize = 12

export function Pager({ size, page, set }) {
  return (
    <div className="rg-page">
      <small>
        {size ? page * pageSize + 1 : 0}–{Math.min(size, (page + 1) * pageSize)} of {size}
      </small>
      {size > pageSize && (
        <div className="row">
          <button
            type="button"
            className="ico outline"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => set(page - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {page + 1} / {Math.ceil(size / pageSize)}
          </span>
          <button
            type="button"
            className="ico outline"
            aria-label="Next page"
            disabled={page + 1 >= Math.ceil(size / pageSize)}
            onClick={() => set(page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
export function State({ children }) {
  const tone = ['Allotted', 'Approved', 'Settled', 'Active', 'Paid', 'Ready'].includes(children)
    ? 'green'
    : ['Pending', 'Unallotted', 'Partial', 'Due today', 'Duplicate'].includes(children)
      ? 'sand'
      : ['Rejected', 'Overdue', 'Conflict', 'Error'].includes(children)
        ? 'orange'
        : ''
  return <span className={'rg-state ' + tone}>{children}</span>
}
export function Select({ label, children, ...props }) {
  return (
    <label className="field">
      {label}
      <select required {...props}>
        {children}
      </select>
    </label>
  )
}
export function Rupees({ label, min = 0, max = 2147483647, ...props }) {
  return (
    <label className="field">
      {label}
      <span className="bk-money">
        <span>Rs</span>
        <input required type="number" min={min} max={max} step={1} inputMode="numeric" {...props} />
      </span>
    </label>
  )
}
export function Notice({ children }) {
  return (
    <div role="status" className="bk-notice">
      {children}
    </div>
  )
}
export function Stats({ items }) {
  return (
    <div className="rg-meta bk-stats">
      {items.map(([caption, value]) => (
        <div key={caption}>
          <small>{caption}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
export async function workbook(filename, sheet, headers, rows = []) {
  const { default: write } = await import('write-excel-file/browser')
  const head = headers.map((value) => ({
    value,
    fontWeight: 'bold',
    color: '#FFFFFF',
    backgroundColor: '#292B2A',
  }))
  await write([head, ...rows], {
    sheet,
    columns: headers.map((v) => ({ width: Math.max(22, v.length + 6) })),
    stickyRows: 1,
  }).toFile(filename + '.xlsx')
}
