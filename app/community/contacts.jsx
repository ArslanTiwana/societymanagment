'use client'
import { useState } from 'react'
import { Field, Panel, Toolbar, Empty, Drawer } from '../kit'
import { Phone, Plus } from 'lucide-react'
import { Note } from '../cases/shared'
export function Contacts({ ctx: { v, save, busy }, notice, error }) {
  const [q, search] = useState(''),
    [id, show] = useState('')
  const rows = v.rows.filter((e) =>
    [e.name, e.phone, e.category].join(' ').toLowerCase().includes(q.toLowerCase().trim()),
  )
  const item = v.rows.find((r) => r.id === id)
  const edit = item ? v.rights.edit : v.rights.create
  return (
    <div className="rg cs">
      <div className="rg-title">
        <div>
          <h1>Emergency telephone directory</h1>
          <small>{v.rows.filter((r) => r.published).length} published contacts</small>
        </div>
        {!v.resident && v.rights.create && (
          <button className="btn dark" onClick={() => show('new')}>
            <Plus size={16} />
            Add contact
          </button>
        )}
      </div>
      {notice && <Note>{notice}</Note>}
      {!id && error && <div className="error">{error}</div>}
      <Panel>
        <Toolbar query={q} setQuery={search} placeholder="Search service, number or category" />
        {rows.map((r) => (
          <div className="ap-row wrap" key={r.id}>
            <span className="grow">
              <b>{r.name}</b>
              <small>
                {r.category} · {r.hours}
              </small>
              <small>{r.published ? 'Confirmed ' + r.verified : 'Draft'}</small>
            </span>
            {r.published ? (
              <a className="btn dark" href={'tel:' + r.phone}>
                <Phone size={16} />
                {r.phone}
              </a>
            ) : (
              <span>{r.phone}</span>
            )}
            {!v.resident && (
              <button className="btn" onClick={() => show(r.id)}>
                Review
              </button>
            )}
          </div>
        ))}
        {!rows.length && <Empty>{q ? 'No matching contacts.' : 'No contacts published yet.'}</Empty>}
      </Panel>
      {id && (
        <Drawer
          title={item ? 'Review contact' : 'Add contact'}
          problem={error}
          close={() => show('')}
          busy={busy}
        >
          <div className="case-stack pad">
            {edit && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  save({ op: 'save', id: item?.id, ...Object.fromEntries(new FormData(e.currentTarget)) })
                }}
              >
                <Field name="name" label="Service" defaultValue={item?.name} />
                <Field name="category" label="Category" defaultValue={item?.category} />
                <Field name="phone" type="tel" label="Telephone" defaultValue={item?.phone} />
                <Field name="hours" label="Availability" defaultValue={item?.hours} />
                <Note>
                  Saving a draft hides this contact from residents until it is confirmed and published.
                </Note>
                <button className="btn dark">Save draft</button>
              </form>
            )}
            {item && (
              <div className="case-box">
                <strong>
                  {item.name} · {item.phone}
                </strong>
                <small>
                  {item.category} · {item.hours}
                </small>
                {v.rights.approve &&
                  (item.published ? (
                    <button className="btn" onClick={() => save({ op: 'unpublish', id })}>
                      Unpublish
                    </button>
                  ) : (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault()
                        save({ op: 'publish', id, confirmed: true })
                      }}
                    >
                      <label>
                        <input type="checkbox" required /> I confirmed this number with the provider
                      </label>
                      <button className="btn dark">Publish</button>
                    </form>
                  ))}
                {!item.published && v.remove && (
                  <button
                    className="btn"
                    onClick={() => {
                      if (window.confirm('Delete this draft?')) save({ op: 'remove', id })
                    }}
                  >
                    Delete draft
                  </button>
                )}
              </div>
            )}
          </div>
        </Drawer>
      )}
    </div>
  )
}
