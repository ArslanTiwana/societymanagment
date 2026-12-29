import { useState } from 'react'
import { Download, FileSpreadsheet, Printer, Upload } from 'lucide-react'
import { Field, Form, Mark } from '../kit'
import { normalize } from '../../lib/registry/options.mjs'
import { ballotColumns } from '../../lib/bookings/terms.mjs'
import { day, Pager, pageSize, Select, State, Stats, workbook } from './common'
import { FileLabel } from './file'

function DecisionFields({ today, earliest, change }) {
  return (
    <>
      <Field label="Decision reference" name="decision" maxLength={100} onChange={change} />
      <Field
        label="Allotment date"
        type="date"
        name="allotted"
        defaultValue={today}
        min={earliest}
        max={today}
        onChange={change}
      />
    </>
  )
}
export function Allot({ ctx, file, data }) {
  const { v } = ctx
  const eligible = v.plots.filter(
    (p) =>
      p.eligible &&
      p.holder === file.holder &&
      p.category === file.category &&
      normalize(p.size) === normalize(file.size),
  )
  const [source, pick] = useState('New plot')
  const create = source === 'New plot'
  const earliest = [file.booked, ...data.history.map((h) => h.since)].sort().at(-1)
  function submit(fields) {
    const { property, plotReference, method, decision, allotted } = fields
    ctx.save({
      op: 'allot',
      id: file.id,
      property: property || null,
      plotReference,
      method,
      decision,
      allotted,
      location: create
        ? Object.fromEntries(v.levels.map((level, i) => [level, fields['level' + i]]))
        : undefined,
    })
  }
  return (
    <Form {...ctx.form} label="Allot plot" onSave={submit}>
      <FileLabel ctx={ctx} file={file} />
      <div className="bk-fields">
        <Select label="Method" name="method">
          <option>Manual</option>
          <option>External ballot</option>
        </Select>
        <Select label="Plot source" value={source} onChange={(e) => pick(e.target.value)}>
          <option>New plot</option>
          <option disabled={!eligible.length}>Existing plot</option>
        </Select>
      </div>
      {create ? (
        <>
          <Field label="Plot reference" name="plotReference" maxLength={48} />
          <div className="bk-fields">
            {v.levels.map((level, i) => (
              <Field
                key={level}
                label={level === 'Property' ? 'Property number' : level}
                name={'level' + i}
                maxLength={level === 'Property' ? 100 : 70}
                required={level === 'Property'}
              />
            ))}
          </div>
          <small>
            Creates a {file.size} {file.category.toLowerCase()} plot in the registry for the current file
            holder. Only the property number is required in the address.
          </small>
        </>
      ) : (
        <>
          <Select label="Registered plot" name="property">
            <option value="">Select a plot</option>
            {eligible.map((p) => (
              <option key={p.id} value={p.id}>
                {p.reference} · {p.address}
              </option>
            ))}
          </Select>
          <small>Only plots registered to this holder with matching category and size are shown.</small>
        </>
      )}
      <DecisionFields today={v.day} earliest={earliest} />
      <small>
        Allotment issues a letter and ends file transfers. The payment schedule stays in place. Possession
        is a separate process.
      </small>
    </Form>
  )
}
export function Letter({ ctx, file, data }) {
  const a = data.allotment
  const entries = [
    ['Membership', a.login],
    ['Booking file', file.reference],
    ['Plot reference', a.plotReference],
    ['Address', a.address],
    ['Category', file.category],
    ['Area', file.size],
    ['Allotment method', a.method],
    ['Decision reference', a.decision],
  ]
  return (
    <div className="rg-detail bk-detail">
      <div className="between wrap bk-actions">
        <button className="bare" onClick={() => ctx.view(file)}>
          Back to file
        </button>
        <button className="btn dark" onClick={() => window.print()}>
          <Printer size={16} />
          Print letter
        </button>
      </div>
      <article className="bk-letter">
        <header className="row">
          <Mark profile={ctx.profile} />
          <h3>{ctx.name}</h3>
        </header>
        <div className="between wrap">
          <strong>{a.letter}</strong>
          <span>{day(a.allotted)}</span>
        </div>
        <h2>Plot allotment letter</h2>
        <p>Dear {a.name},</p>
        <p>{ctx.name} confirms the following plot allotment in your name.</p>
        <dl>
          {entries.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>
          Your agreed payment schedule remains in effect. Physical possession requires a separate handover.
        </p>
        <footer>Authorized signature and society stamp</footer>
      </article>
    </div>
  )
}
function Preview({ rows }) {
  const [filter, pick] = useState('All'),
    [page, set] = useState(0)
  const visible = filter === 'All' ? rows : rows.filter((r) => r.status === filter)
  return (
    <div className="bk-stack">
      <div className="rg-filters">
        {['All', 'Ready', 'Duplicate', 'Error'].map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => {
              pick(k)
              set(0)
            }}
          >
            {k} · {k === 'All' ? rows.length : rows.filter((r) => r.status === k).length}
          </button>
        ))}
      </div>
      {visible.slice(page * pageSize, page * pageSize + pageSize).map((r) => (
        <div key={r.row} className="bk-entry">
          <div>
            <strong>
              Row {r.row} · {r.reference || '—'} → {r.plotReference || '—'}
            </strong>
            <small>{r.address}</small>
            <small>{r.message}</small>
          </div>
          <State>{r.status}</State>
        </div>
      ))}
      <Pager size={visible.length} page={page} set={set} />
    </div>
  )
}
export function Ballot({ ctx }) {
  const [upload, pick] = useState(null),
    [rows, set] = useState(null),
    [error, fail] = useState(''),
    [reading, read] = useState(false)
  const { v } = ctx
  function reset() {
    set(null)
    fail('')
    ctx.fail('')
  }
  async function template() {
    try {
      await workbook(ctx.slug + '-ballot', 'Ballot results', ballotColumns(v.levels))
    } catch (e) {
      fail('Could not create a template. ' + e.message)
    }
  }
  async function open(f) {
    if (!f) return
    reset()
    pick(null)
    read(true)
    try {
      if (!f.name.toLowerCase().endsWith('.xlsx') || f.size > 6000000)
        throw Error('Choose an .xlsx workbook up to 6 MB.')
      const { readSheet } = await import('read-excel-file/browser')
      const values = await readSheet(f)
      if (values.length < 2 || values.length > 501)
        throw Error('Enter 1 to 500 results below the header row.')
      pick({ name: f.name, values })
    } catch (e) {
      fail(e.message || 'Could not read the workbook. Check the template and try again.')
    } finally {
      read(false)
    }
  }
  const confirmed = rows?.filter((r) => r.status === 'Ready').map((r) => r.row) || []
  async function submit({ decision, allotted }) {
    if (!upload || reading) return
    const payload = { rows: upload.values, decision, allotted }
    if (rows) return ctx.save({ op: 'import', ...payload, confirmed })
    read(true)
    fail('')
    try {
      set((await ctx.api({ op: 'preview', version: v.version, ...payload })).rows)
    } catch (e) {
      fail(e.message)
    } finally {
      read(false)
    }
  }
  return (
    <Form
      {...ctx.form}
      busy={reading || ctx.busy}
      invalid={!upload || (!!rows && !confirmed.length)}
      label={rows ? 'Confirm results' : 'Preview results'}
      onSave={submit}
    >
      <div className="rg-import-head">
        <FileSpreadsheet size={29} />
        <div>
          <h3>External ballot</h3>
          <small>1–500 results · .xlsx · Up to 6 MB</small>
        </div>
        <button className="btn small" type="button" onClick={template}>
          <Download size={16} />
          Template
        </button>
      </div>
      <small>
        Use one row per booked file. For an existing plot, enter its reference and leave all address fields
        blank. For a new plot, include its property number under Address / Property. Format references with
        leading zeros as text.
      </small>
      <DecisionFields today={v.day} change={reset} />
      <label className="rg-upload">
        <Upload size={18} />
        {upload?.name || 'Choose workbook'}
        <input
          type="file"
          aria-label="Excel workbook"
          accept=".xlsx"
          onChange={(e) => {
            open(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {reading && <small role="status">Checking the results…</small>}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {rows && (
        <>
          <Stats
            items={[
              ['Ready to allot', confirmed.length],
              ['Excluded', rows.length - confirmed.length],
            ]}
          />
          <small>
            Confirming will issue letters and link the plots for all ready rows, including results hidden by
            the filter. Correct excluded rows and upload them separately.
          </small>
          <Preview rows={rows} />
        </>
      )}
    </Form>
  )
}
