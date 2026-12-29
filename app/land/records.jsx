import { useState } from 'react'
import { ArrowUp, ArrowDown, X, FileText, MapPin, Upload, Plus } from 'lucide-react'
import { Panel, Table, Field, Form, Line, Empty, Toolbar, Tag } from '../kit'
const contains = (s, q) => s.toLowerCase().includes(q.trim().toLowerCase())
export function Register({ ctx, locations }) {
  const { rights, levels, properties, parcels, features } = ctx.v
  const [query, find] = useState('')
  const rows = (locations ? properties : parcels).filter((p) =>
    contains(locations ? p.address : [p.label, p.khewat, p.khatooni, p.area].join(' '), query),
  )
  return (
    <Panel
      title={locations ? 'Property locations' : 'Original land records'}
      action={
        locations ? (
          <div className="row wrap">
            {rights.location && levels.length > 1 && (
              <button className="btn small" onClick={() => ctx.open('Rename location')}>
                Rename location
              </button>
            )}
            {rights.configure && (
              <button className="btn small" onClick={() => ctx.open('Address hierarchy')}>
                Edit hierarchy
              </button>
            )}
          </div>
        ) : (
          rights.create && (
            <button className="btn dark" onClick={() => ctx.open('New land record')}>
              <Plus size={16} />
              New record
            </button>
          )
        )
      }
    >
      {locations && <p className="lm-order">{levels.join('  →  ')}</p>}
      <Toolbar
        query={query}
        setQuery={find}
        placeholder={locations ? 'Search addresses' : 'Search Mouza, Khasra or Khewat'}
      />
      {rows.length ? (
        <Table
          headers={
            locations
              ? ['Property', 'Address', 'Map', 'Actions']
              : [
                  'Mouza',
                  'Khasra',
                  'Khewat',
                  'Area',
                  'Properties',
                  ...(rights.disputes ? ['Open disputes'] : ['Khatooni']),
                  'Actions',
                ]
          }
        >
          {rows.map((p) => {
            const f = features.find((f) => f[locations ? 'property' : 'parcel'] === p.id)
            return locations ? (
              <tr key={p.id}>
                <td>{p.location.Property}</td>
                <td>{p.address}</td>
                <td>
                  {f ? (
                    <button className="bare" onClick={() => ctx.showMap({ shape: f.id })}>
                      <MapPin size={16} />
                      Locate
                    </button>
                  ) : rights.create ? (
                    <button className="bare" onClick={() => ctx.showMap({ kind: 'Plot', property: p.id })}>
                      Draw plot
                    </button>
                  ) : (
                    'Unmapped'
                  )}
                </td>
                <td>
                  <div className="row wrap">
                    {rights.location && !p.unit && (
                      <button className="bare" onClick={() => ctx.open('Edit address', p)}>
                        Edit
                      </button>
                    )}
                    {rights.registry && (
                      <a href={ctx.registry(p.id)} className="bare">
                        Open ↗
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={p.id}>
                <td>{p.mouza}</td>
                <td>{p.khasra}</td>
                <td>{p.khewat}</td>
                <td>{p.area}</td>
                <td>{p.properties.length}</td>
                <td>
                  {rights.disputes
                    ? p.disputes.filter((d) => d.status === 'Open').length
                    : p.khatooni || '—'}
                </td>
                <td>
                  <button className="bare" onClick={() => ctx.open('Land record', p)}>
                    View details
                  </button>
                </td>
              </tr>
            )
          })}
        </Table>
      ) : (
        <Empty>{query ? 'No matches.' : 'No records yet.'}</Empty>
      )}
    </Panel>
  )
}
export function ParcelInfo({ ctx, p }) {
  const { features, byId, rights, files } = ctx.v
  const documents = files.filter((f) => f.parcel === p.id)
  const a = p.acquisition
  return (
    <div className="stack">
      <div>
        <h2>{p.label}</h2>
        <p>
          Khewat {p.khewat} · Khatooni {p.khatooni || '—'} · {p.area}
        </p>
        <small>{p.notes}</small>
      </div>
      <div className="row wrap">
        {rights.edit && (
          <button className="btn dark" onClick={() => ctx.open('Edit land record', p)}>
            Edit record
          </button>
        )}
        {rights.create && (
          <button className="btn" onClick={() => ctx.showMap({ kind: 'Parcel', parcel: p.id })}>
            Draw parcel
          </button>
        )}
        {features
          .filter((f) => f.parcel === p.id)
          .map((f, i) => (
            <button className="bare" key={f.id} onClick={() => ctx.showMap({ shape: f.id })}>
              Locate boundary {i + 1}
            </button>
          ))}
      </div>
      <Panel title={'Linked properties · ' + p.properties.length}>
        {p.properties.map((id) => {
          const f = features.find((f) => f.property === id)
          return (
            <Line
              key={id}
              title={byId.get(id)?.address}
              onClick={f ? () => ctx.showMap({ shape: f.id }) : undefined}
            >
              {f && <MapPin size={16} />}
            </Line>
          )
        })}
      </Panel>
      {a && (
        <>
          <Panel title="Acquisition">
            <Line
              title={a.seller || 'Seller unknown'}
              sub={[a.date, a.price != null ? 'PKR ' + a.price.toLocaleString('en-PK') : null]
                .filter(Boolean)
                .join(' · ')}
            />
            <Line title={'Deed ' + (a.deed || '—')} sub={'Mutation ' + (a.mutation || '—')} />
          </Panel>
          <Panel title={'Ownership history · ' + p.owners.length}>
            {p.owners.map((o, i) => (
              <Line key={i} title={o.name} sub={[o.from || 'Unknown', o.to || 'Current'].join(' – ')}>
                {o.share}
              </Line>
            ))}
          </Panel>
        </>
      )}
      {rights.disputes && (
        <Panel title={'Disputes · ' + p.disputes.length}>
          {p.disputes.map((d, i) => (
            <Line key={i} title={d.reference} sub={[d.date, d.party, d.notes].filter(Boolean).join(' · ')}>
              <Tag>{d.status}</Tag>
            </Line>
          ))}
        </Panel>
      )}
      <Panel
        title={'Documents · ' + documents.length}
        action={
          rights.create && (
            <button className="bare" onClick={() => ctx.open('Attach document', p)}>
              <Upload size={16} />
              Attach
            </button>
          )
        }
      >
        {documents.map((f) => (
          <Line
            key={f.id}
            title={f.title}
            icon={FileText}
            sub={f.kind}
            onClick={() => ctx.open('Document', f)}
          />
        ))}
      </Panel>
    </div>
  )
}
function Entries({ label, items, set, fields }) {
  return (
    <div className="stack">
      <div className="row between">
        <h3>{label}</h3>
        <button
          type="button"
          className="bare"
          onClick={() => set([...items, { ...(label === 'Disputes' ? { status: 'Open' } : {}) }])}
        >
          + Add
        </button>
      </div>
      {items.map((o, i) => (
        <div key={i} className="lm-entry">
          {fields.map(([k, l, t = 'text', required = false]) => {
            const edit = (e) => set(items.map((x, j) => (i === j ? { ...x, [k]: e.target.value } : x)))
            return k === 'status' ? (
              <label className="field" key={k}>
                Status
                <select value={o.status} onChange={edit}>
                  {['Open', 'Resolved', 'Withdrawn'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ) : (
              <Field key={k} type={t} label={l} required={required} value={o[k] || ''} onChange={edit} />
            )
          })}
          <button className="bare" type="button" onClick={() => set(items.filter((_, j) => j !== i))}>
            Remove entry
          </button>
        </div>
      ))}
    </div>
  )
}
export function ParcelForm({ ctx, p = {} }) {
  const { rights, properties } = ctx.v
  const [owners, setOwners] = useState(p.owners || []),
    [disputes, setDisputes] = useState(p.disputes || []),
    [links, link] = useState(p.properties || []),
    [q, search] = useState('')
  const a = p.acquisition || {}
  return (
    <Form
      {...ctx.form}
      label="Save record"
      onSave={({ price, date, seller, deed, mutation, ...b }) =>
        ctx.save({
          ...b,
          op: 'parcel',
          id: p.id,
          properties: links,
          ...(rights.ownership
            ? { acquisition: { date, seller, deed, mutation, price: price ? +price : null }, owners }
            : {}),
          ...(rights.disputes ? { disputes } : {}),
        })
      }
    >
      <div className="lm-pair">
        {['Mouza', 'Khasra', 'Khewat', 'Khatooni', 'Area', 'Notes'].map((label) => (
          <Field
            label={label}
            key={label}
            name={label.toLowerCase()}
            defaultValue={p[label.toLowerCase()]}
            required={!['Khatooni', 'Notes'].includes(label)}
          />
        ))}
      </div>
      <h3>Linked properties · {links.length}</h3>
      <input
        type="search"
        placeholder="Find an address"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="lm-links">
        {properties
          .filter((x) => contains(x.address, q))
          .map((x) => (
            <label key={x.id}>
              <input
                type="checkbox"
                checked={links.includes(x.id)}
                onChange={(e) =>
                  link(e.target.checked ? [...links, x.id] : links.filter((id) => id !== x.id))
                }
              />{' '}
              {x.address}
            </label>
          ))}
      </div>
      {rights.ownership && (
        <>
          <h3>Acquisition</h3>
          <div className="lm-pair">
            {[
              ['seller', 'Seller'],
              ['date', 'Acquired', 'date'],
              ['deed', 'Deed number'],
              ['mutation', 'Mutation'],
              ['price', 'Price (PKR)', 'number'],
            ].map(([k, l, t]) => (
              <Field
                key={k}
                name={k}
                label={l}
                type={t}
                min={t === 'number' ? 0 : undefined}
                required={false}
                defaultValue={a[k] ?? ''}
              />
            ))}
          </div>
          <Entries
            label="Ownership history"
            items={owners}
            set={setOwners}
            fields={[
              ['name', 'Owner', 'text', true],
              ['share', 'Share', 'text', true],
              ['from', 'From', 'date'],
              ['to', 'Until', 'date'],
            ]}
          />
        </>
      )}
      {rights.disputes && (
        <Entries
          label="Disputes"
          items={disputes}
          set={setDisputes}
          fields={[
            ['reference', 'Case reference', 'text', true],
            ['date', 'Filed on', 'date'],
            ['party', 'Party'],
            ['status', 'Status'],
            ['notes', 'Details / outcome'],
          ]}
        />
      )}
    </Form>
  )
}
export function Address({ ctx, p }) {
  return (
    <Form {...ctx.form} onSave={(location) => ctx.save({ op: 'location', id: p.id, location })}>
      {ctx.v.levels.map((k) => (
        <Field
          key={k}
          name={k}
          label={k}
          maxLength={100}
          required={k === 'Property'}
          defaultValue={p.location[k]}
        />
      ))}
    </Form>
  )
}
export function Rename({ ctx }) {
  const { levels, properties } = ctx.v
  const [level, setLevel] = useState(levels[0])
  const groups = new Map()
  for (const p of properties) {
    const old = p.location[level]
    if (!old) continue
    const parent = Object.fromEntries(levels.slice(0, levels.indexOf(level)).map((k) => [k, p.location[k]]))
    const title = [
      ...Object.entries(parent)
        .filter((x) => x[1])
        .map(([k, v]) => k + ' ' + v),
      level + ' ' + old,
    ].join(' · ')
    if (!groups.has(title)) groups.set(title, { old, parent, count: 0 })
    groups.get(title).count++
  }
  return (
    <Form
      {...ctx.form}
      onSave={({ name, group }) => ctx.save({ op: 'rename', name, level, ...groups.get(group) })}
    >
      <p>
        All properties in the selected location will be updated together. Map shapes, ownership and billing
        links stay in place.
      </p>
      <label className="field">
        Level
        <select value={level} onChange={(e) => setLevel(e.target.value)}>
          {levels.slice(0, -1).map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <label className="field">
        Current location
        <select name="group" required key={level} defaultValue="">
          <option value="">Select location</option>
          {[...groups].map(([title, g]) => (
            <option key={title} value={title}>
              {title} ({g.count})
            </option>
          ))}
        </select>
      </label>
      <Field label="New value" name="name" hint="Enter the value only, for example A or 12." />
    </Form>
  )
}
export function Hierarchy({ ctx }) {
  const [order, set] = useState(ctx.v.levels.slice(0, -1)),
    [name, change] = useState('')
  const move = (i, d) => {
    const next = [...order]
    next.splice(i + d, 0, next.splice(i, 1)[0])
    set(next)
  }
  return (
    <Form
      {...ctx.form}
      label="Publish hierarchy"
      invalid={JSON.stringify([...order, 'Property']) === JSON.stringify(ctx.v.levels)}
      onSave={() => ctx.hierarchy([...order, 'Property'])}
    >
      <p>
        Arrange levels from largest to smallest. Removing a level hides its values. Restore it with the same
        name to see them again.
      </p>
      {order.map((k, i) => (
        <div key={k} className="row between">
          <strong>{k}</strong>
          <div className="row">
            <button
              type="button"
              className="ico"
              aria-label={'Move ' + k + ' up'}
              disabled={!i}
              onClick={() => move(i, -1)}
            >
              <ArrowUp size={17} />
            </button>
            <button
              type="button"
              className="ico"
              aria-label={'Move ' + k + ' down'}
              disabled={i === order.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={17} />
            </button>
            <button
              type="button"
              className="ico"
              aria-label={'Remove ' + k}
              onClick={() => set(order.filter((v) => v !== k))}
            >
              <X size={17} />
            </button>
          </div>
        </div>
      ))}
      <div className="row">
        <input
          placeholder="New level, e.g. Zone"
          value={name}
          onChange={(e) => change(e.target.value)}
          maxLength={30}
        />
        <button
          className="btn"
          type="button"
          disabled={!name.trim() || order.length === 9 || [...order, 'Property'].includes(name.trim())}
          onClick={() => {
            set([...order, name.trim()])
            change('')
          }}
        >
          Add
        </button>
      </div>
      <strong>{[...order, 'Property'].join(' → ')}</strong>
    </Form>
  )
}
