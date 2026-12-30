import { useRef, useEffect, useState, Children, cloneElement } from 'react'
import { Building2, X, ChevronRight, Search, Eye, EyeOff, Inbox } from 'lucide-react'

export function Mark({ profile = {} }) {
  return profile.logo ? (
    <img className="logo" src={profile.logo} width="32" height="32" alt="" />
  ) : (
    <Building2 size={29} className="red" />
  )
}
export function theme(profile) {
  return {
    '--ink': profile.primary,
    '--accent': profile.accent,
    '--tint': 'color-mix(in srgb,var(--accent) 13%,var(--surface))',
  }
}
export function date(value) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}
export function stamp(value) {
  return (
    date(value) +
    ' · ' +
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  )
}
export function Tag({ children, tone = '' }) {
  return <span className={'tag ' + tone}>{children}</span>
}
export function Panel({ title, action, children, className = '' }) {
  return (
    <section className={'panel ' + className}>
      {title && (
        <div className="panelhead">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={24} />
      {children}
    </div>
  )
}
export function Line({ title, sub, icon: Icon, onClick, children }) {
  const Element = onClick ? 'button' : 'div'
  return (
    <Element className="ap-row" onClick={onClick}>
      {Icon && <Icon size={19} />}
      <span className="grow">
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {children}
      {onClick && <ChevronRight size={16} />}
    </Element>
  )
}
export function Toolbar({ query, setQuery, placeholder, children }) {
  return (
    <div className="toolbar row wrap">
      <label className="finder row">
        <Search size={17} />
        <input
          aria-label={placeholder}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
        />
      </label>
      {children}
    </div>
  )
}
export function Field({ label, hint, ...rest }) {
  return (
    <label className="field">
      {label}
      <input required {...rest} />
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Password({ label = 'Password', name = 'password', fresh = false, autoFocus = false }) {
  const [show, toggle] = useState(false)
  return (
    <label className="field">
      {label}
      <span className="password">
        <input
          name={name}
          type={show ? 'text' : 'password'}
          autoFocus={autoFocus}
          required
          minLength={fresh ? 12 : 1}
          maxLength={256}
          autoComplete={fresh ? 'new-password' : 'current-password'}
        />
        <button
          type="button"
          className="ico"
          aria-label={show ? 'Hide password' : 'Show password'}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
      {fresh && <small>Use at least 12 characters.</small>}
    </label>
  )
}
export function Drawer({ title, children, close, problem, busy }) {
  const ref = useRef(null)
  useEffect(() => {
    const element = ref.current
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="drawer">
        <div className="between drawer-head">
          <h2>{title}</h2>
          <button className="ico" aria-label="Close" disabled={busy} onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="drawer-main">{children}</div>
        {problem && (
          <div className="error" role="alert">
            {problem}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function Form({ children, onSave, label = 'Save changes', busy, cancel, invalid }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave(Object.fromEntries(new FormData(e.currentTarget)))
      }}
    >
      <fieldset disabled={busy} className="stack">
        {children}
      </fieldset>
      <div className="foot row">
        <button type="button" className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button className="btn dark" disabled={busy || invalid}>
          {busy ? 'Saving…' : label}
        </button>
      </div>
    </form>
  )
}
export function Table({ headers = [], children }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Children.map(children, (row) =>
            cloneElement(
              row,
              {},
              Children.map(
                row.props.children,
                (cell, index) => cell && cloneElement(cell, { 'data-label': headers[index] }),
              ),
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Details({ data }) {
  if (typeof data !== 'object' || data === null)
    return <span>{typeof data === 'boolean' ? (data ? 'Yes' : 'No') : String(data ?? '—')}</span>
  if (Array.isArray(data) && !data.length) return <span>None</span>
  if (Array.isArray(data) && typeof data[0] === 'string') return <span>{data.join(', ')}</span>
  return (
    <div className="details">
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          {!Array.isArray(data) && <b>{k.replace(/([A-Z])/g, ' $1')}</b>}
          <Details data={v} />
        </div>
      ))}
    </div>
  )
}
