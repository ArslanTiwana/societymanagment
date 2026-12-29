import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Field, Form } from '../kit'
import { classesFor } from '../../lib/registry/options.mjs'

const plain = (values) => values.map((x) => [x, x])
function Select({ label, values, ...rest }) {
  return (
    <label className="field">
      {label}
      <select required {...rest}>
        {values.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  )
}
function AddressFields({ ctx, p = {}, building = false, unit = false, prefix = '' }) {
  const { levels } = ctx.v.rules
  return (
    <>
      {!unit && (
        <div className="rg-pair">
          {levels.slice(0, -1).map((k, i) => (
            <Field
              label={k}
              name={prefix + 'level' + i}
              key={k}
              required={false}
              maxLength={70}
              defaultValue={p.location?.[k] || ''}
            />
          ))}
        </div>
      )}
      {!building && (
        <div className="rg-pair">
          <Field
            label={unit ? 'Unit number' : 'Property number or name'}
            name={prefix + 'label'}
            defaultValue={p.unit || p.location?.Property}
            maxLength={unit ? 52 : 100}
            placeholder={unit ? 'Flat 101' : 'Plot 27'}
          />
          {unit && (
            <Field
              label="Floor"
              name={prefix + 'floor'}
              defaultValue={p.floor || ''}
              maxLength={40}
              required={false}
            />
          )}
        </div>
      )}
    </>
  )
}
function address(levels, data, prefix = '', unit = false) {
  const location = { Property: data[prefix + 'label'] }
  if (!unit)
    levels.slice(0, -1).forEach((k, i) => {
      location[k] = data[prefix + 'level' + i] || ''
    })
  return location
}
export function BuildingForm({ ctx, p = {} }) {
  const { v } = ctx
  const count = v.current.filter((x) => x.building === p.id).length
  return (
    <Form
      {...ctx.form}
      label={p.id ? 'Update building' : 'Create building'}
      onSave={(d) => {
        const location = address(v.rules.levels, d)
        delete location.Property
        ctx.save({ op: 'building', id: p.id, name: d.name, reference: d.reference, location })
      }}
    >
      <p>
        {count
          ? 'This updates the shared address of ' + count + ' current units.'
          : 'A building groups units at one address. Add separately owned units after saving.'}
      </p>
      <Field
        name="name"
        label="Building name"
        defaultValue={p.name}
        placeholder="Olive Court"
        maxLength={45}
      />
      <Field
        name="reference"
        label="Building reference"
        defaultValue={p.reference}
        placeholder="OC-01"
        maxLength={48}
      />
      <AddressFields ctx={ctx} p={p} building />
    </Form>
  )
}
function Holding({ ctx, p = {}, prefix = '', fixed }) {
  const { rules, buildings } = ctx.v
  const [parent, select] = useState(p.building || '')
  const types = classesFor(rules)
  const list = parent
    ? types.filter((k) => !['Plot', 'House'].includes(k))
    : types.filter((k) => !['Flat', 'Portion', 'Apartment'].includes(k))
  const b = buildings.find((x) => x.id === parent)
  return (
    <>
      <Field
        label="Registry reference"
        name={prefix + 'reference'}
        defaultValue={p.reference || ''}
        maxLength={48}
        placeholder="e.g. P-0247"
      />
      {fixed || p.building ? (
        <>
          <input type="hidden" name={prefix + 'building'} value={parent} />
          {b && <small>{b.address}</small>}
        </>
      ) : (
        <Select
          label="Parent building"
          name={prefix + 'building'}
          required={false}
          value={parent}
          onChange={(e) => select(e.target.value)}
          values={[
            ['', 'Standalone property'],
            ...buildings.map((x) => [x.id, x.reference + ' · ' + x.name]),
          ]}
        />
      )}
      {b && (
        <p className="rg-hint">
          Each registered unit has its own owner and bills. For a rented portion of one house, use the
          owner’s renter settings.
        </p>
      )}
      <AddressFields key={parent} ctx={ctx} p={p} prefix={prefix} unit={!!parent} />
      <div className="rg-pair">
        <Select
          key={parent}
          label="Class"
          name={prefix + 'kind'}
          defaultValue={p.kind || list[0]}
          values={plain(list)}
        />
        <Select
          label="Category"
          name={prefix + 'type'}
          defaultValue={p.type || rules.categories[0]}
          values={plain([...new Set([...rules.categories, ...(p.type ? [p.type] : [])])])}
        />
      </div>
      <Field
        label="Registered size"
        name={prefix + 'size'}
        maxLength={60}
        placeholder="10 marla or 950 sq ft"
        defaultValue={p.size || ''}
        list="rg-sizes"
      />
    </>
  )
}
function readHolding(rules, d, prefix = '') {
  const { levels } = rules
  const get = (k) => d[prefix + k]
  return {
    reference: get('reference'),
    building: get('building') || null,
    location: address(levels, d, prefix, !!get('building')),
    floor: get('floor') || '',
    kind: get('kind'),
    type: get('type'),
    size: get('size'),
  }
}
function Owners({ ctx, required }) {
  const [count, change] = useState(required?.length || 1)
  const people = ctx.v.members.filter((p) => p.status !== 'deceased')
  const choices = people.map((p) => [p.id, p.login + ' · ' + p.name])
  return (
    <div className="stack tight">
      <h3>{required ? 'Confirm resulting ownership' : 'Ownership'}</h3>
      {Array.from({ length: count }, (_, i) => (
        <div className="rg-share" key={i}>
          {required ? (
            <>
              <input name={'owner' + i} type="hidden" value={required[i]} />
              <span>{ctx.v.people.get(required[i])?.name}</span>
            </>
          ) : (
            <Select
              label={i ? 'Co-owner' : 'Primary owner'}
              name={'owner' + i}
              defaultValue=""
              values={[['', 'Select member'], ...choices]}
            />
          )}
          <Field
            label="Share (%)"
            name={'share' + i}
            type="number"
            min="0.01"
            step="0.01"
            max="100"
            defaultValue={count === 1 ? 100 : undefined}
          />
        </div>
      ))}
      {required ? (
        <Select
          label="Primary owner"
          name="primary"
          values={choices.filter(([id]) => required.includes(id))}
        />
      ) : (
        <div className="row between">
          <button
            className="bare"
            disabled={count >= people.length}
            type="button"
            onClick={() => change(count + 1)}
          >
            + Co-owner
          </button>
          {count > 1 && (
            <button type="button" className="bare" onClick={() => change(count - 1)}>
              Remove last
            </button>
          )}
        </div>
      )}
      <small>Shares must add up to 100%. Only the primary owner manages this holding.</small>
    </div>
  )
}
function owners(d) {
  const shares = []
  for (let i = 0; d['owner' + i]; i++)
    shares.push({ id: d['owner' + i], share: Math.round(Number(d['share' + i]) * 100) })
  return { holder: d.primary || d.owner0, shares }
}
export function PropertyForm({ ctx, p = {} }) {
  return (
    <Form
      {...ctx.form}
      label={p.id ? 'Update property' : 'Register property'}
      onSave={(d) =>
        ctx.save({ op: 'property', id: p.id, ...readHolding(ctx.v.rules, d), ...(!p.id ? owners(d) : {}) })
      }
    >
      <Holding ctx={ctx} p={p} />
      {!p.id ? <Owners ctx={ctx} /> : <small>Use property access to record a change of owner.</small>}
    </Form>
  )
}
export function Occupancy({ ctx, p }) {
  const completed = p.certificate || p.confirmed
  const [stage, set] = useState(completed ? 'Completed' : p.construction ? 'Under construction' : 'Vacant')
  return (
    <Form
      {...ctx.form}
      label="Save occupancy"
      onSave={(d) =>
        ctx.save({
          op: 'occupancy',
          id: p.id,
          stage,
          portions: +d.portions,
          occupied: d.occupied === '' ? null : +d.occupied,
        })
      }
    >
      <h3>{p.address}</h3>
      <Select
        label="Construction stage"
        value={stage}
        onChange={(e) => set(e.target.value)}
        values={plain(
          p.certificate || (completed && !ctx.v.rights.approve)
            ? ['Completed']
            : ['Vacant', 'Under construction', ...(ctx.v.rights.approve ? ['Completed'] : [])],
        )}
      />
      <Field label="Total portions" name="portions" defaultValue={p.portions || 1} min="1" type="number" />
      <Field
        label="Occupied portions"
        required={false}
        name="occupied"
        defaultValue={p.occupied ?? ''}
        min="0"
        type="number"
        hint="Leave blank if unknown. Use one portion for an undivided property."
      />
    </Form>
  )
}
export function Charge({ ctx, p }) {
  return (
    <Form
      {...ctx.form}
      label="Issue charge"
      onSave={(d) => ctx.save({ op: 'charge', id: p.id, ...d, amount: +d.amount })}
    >
      <h3>{p.address}</h3>
      <Select
        label="Assign to"
        name="renter"
        required={false}
        values={[
          ['', 'Primary owner · ' + ctx.v.people.get(p.holder)?.name],
          ...(p.leases || [])
            .filter((l) => l.state === 'active')
            .map((l) => [l.person, l.name + ' · ' + (l.portion || 'Full tenancy')]),
        ]}
      />
      <Field label="Description" maxLength={120} name="title" placeholder="Maintenance charge" />
      <Field label="Amount (PKR)" name="amount" type="number" step="1" min="1" max="2147483647" />
      <Field label="Due date" name="due" type="date" min={ctx.v.day} />
      <small>This charge appears on this holding only. Renters see only their assigned bills.</small>
    </Form>
  )
}
export function Restructure({ ctx, p, split }) {
  const { current, rules, people } = ctx.v
  const [chosen, set] = useState([]),
    [count, change] = useState(split ? 2 : 1),
    [q, find] = useState('')
  const choices = current.filter((x) => x.id !== p.id && x.building === p.building)
  const inputs = [p, ...choices.filter((x) => chosen.includes(x.id))]
  const different = inputs.some(
    (x) =>
      x.holder !== p.holder ||
      Object.keys(x.shares).length !== Object.keys(p.shares).length ||
      Object.keys(p.shares).some((k) => x.shares[k] !== p.shares[k]),
  )
  const members = [...new Set(inputs.flatMap((x) => Object.keys(x.shares)))]
  const submit = (d) => {
    const results = Array.from({ length: count }, (_, i) => ({
      ...readHolding(rules, d, i + '_'),
      ...(different ? owners(d) : {}),
    }))
    ctx.save({ op: split ? 'split' : 'merge', sources: inputs.map((x) => x.id), results, reason: d.reason })
  }
  return (
    <Form
      {...ctx.form}
      invalid={!split && !chosen.length}
      onSave={submit}
      label={split ? 'Confirm subdivision' : 'Confirm amalgamation'}
    >
      <h3>{p.address}</h3>
      {!split && (
        <>
          <Field
            type="search"
            required={false}
            label="Other current properties"
            placeholder="Find by address or reference"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          <div className="rg-choices">
            {choices
              .filter((x) => (x.reference + ' ' + x.address).toLowerCase().includes(q.toLowerCase()))
              .map((x) => (
                <label key={x.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(x.id)}
                    onChange={(e) =>
                      set(e.target.checked ? [...chosen, x.id] : chosen.filter((id) => id !== x.id))
                    }
                  />{' '}
                  {x.reference} · {x.address}
                </label>
              ))}
            {!choices.length && 'No other properties in this group.'}
          </div>
          <small>
            {inputs.length} selected · {inputs.map((x) => x.reference).join(', ')}
          </small>
        </>
      )}
      {different ? (
        <Owners key={members.join()} ctx={ctx} required={members} />
      ) : (
        <p>Current shares will carry over. The primary owner is {people.get(p.holder)?.name}.</p>
      )}
      {Array.from({ length: count }, (_, i) => (
        <section className="rg-result" key={i}>
          <h3>{split ? 'Resulting property ' + (i + 1) : 'Merged property'}</h3>
          <Holding
            ctx={ctx}
            p={{
              ...p,
              id: null,
              reference: '',
              unit: '',
              location: { ...p.location, Property: '' },
              size: '',
            }}
            prefix={i + '_'}
            fixed
          />
        </section>
      ))}
      {split && (
        <div className="row between">
          <button type="button" className="bare" disabled={count >= 50} onClick={() => change(count + 1)}>
            <Plus size={15} />
            Add result
          </button>
          {count > 2 && (
            <button className="bare" type="button" onClick={() => change(count - 1)}>
              Remove last
            </button>
          )}
        </div>
      )}
      <Field name="reason" label="Approval reference" maxLength={150} />
      <label className="rg-confirm">
        <input type="checkbox" required /> I have checked the approval and sizes. This retires the original
        records and archives their outlines. New boundaries must be drawn separately.
      </label>
    </Form>
  )
}
