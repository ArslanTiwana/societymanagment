import { useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Tag, Table, Form } from '../kit'
import { columns, classesFor, importLimit } from '../../lib/registry/options.mjs'

async function workbook(header, rows, filename) {
  const { default: write } = await import('write-excel-file/browser')
  const head = header.map((value) => ({
    value,
    fontWeight: 'bold',
    color: '#FFFFFF',
    backgroundColor: '#292B2A',
  }))
  await write([head, ...rows], {
    sheet: 'Properties',
    columns: header.map((value) => ({ width: Math.max(20, value.length + 5) })),
    stickyRows: 1,
  }).toFile(filename + '.xlsx')
}
export async function extract(ctx, items) {
  const { rights, blocks, people } = ctx.v
  const headers = [
    'Reference',
    'Property',
    'Address',
    'Class',
    'Category',
    'Size',
    'Building',
    'Floor',
    'Status',
    ...(rights.owners ? ['Primary owner', 'Membership'] : []),
    ...(rights.billing ? ['Due (PKR)'] : []),
  ]
  const rows = items.map((p) => [
    p.reference,
    p.unit || p.location.Property,
    p.address,
    p.kind,
    p.type || '',
    p.size || '',
    blocks.get(p.building)?.reference || '',
    p.floor || '',
    p.retired ? 'Retired' : p.status,
    ...(rights.owners ? [people.get(p.holder)?.name || '', people.get(p.holder)?.login || ''] : []),
    ...(rights.billing ? [p.balance] : []),
  ])
  return workbook(headers, rows, ctx.slug + '-registry')
}
export function ImportForm({ ctx }) {
  const [source, choose] = useState(null),
    [working, loading] = useState(false),
    [message, error] = useState(''),
    [filter, pick] = useState('All'),
    [page, set] = useState(0)
  const { rules } = ctx.v
  async function file(f) {
    if (!f) return
    loading(true)
    error('')
    choose(null)
    pick('All')
    set(0)
    try {
      if (!f.name.toLowerCase().endsWith('.xlsx') || f.size > 6000000)
        throw Error('Select an .xlsx file up to 6 MB.')
      const { readSheet } = await import('read-excel-file/browser')
      const values = await readSheet(f)
      if (values.length > importLimit + 1) throw Error('Import up to 3,000 records in one file.')
      const result = await ctx.api({ op: 'preview', rows: values, version: ctx.v.version })
      choose({ name: f.name, values, rows: result.rows })
    } catch (e) {
      error(e.message || 'Cannot read this workbook. Check the template and try again.')
    } finally {
      loading(false)
    }
  }
  const rows = source?.rows || []
  const ready = rows.filter((r) => r.status === 'Ready')
  const visible = filter === 'All' ? rows : rows.filter((r) => r.status === filter)
  const locked = working || ctx.busy
  return (
    <Form
      {...ctx.form}
      busy={locked}
      invalid={!ready.length}
      label={'Import ' + ready.length + (ready.length === 1 ? ' property' : ' properties')}
      onSave={() => ctx.save({ op: 'import', rows: source.values, confirmed: ready.map((r) => r.row) })}
    >
      <div className="rg-import-head">
        <FileSpreadsheet size={29} />
        <div>
          <h3>Import from Excel</h3>
          <small>1–3,000 records · .xlsx · Up to 6 MB</small>
        </div>
        <button
          type="button"
          className="btn small"
          onClick={async () => {
            try {
              await workbook(
                columns(rules.levels, ctx.v.rights.membership),
                [],
                ctx.slug + '-property-template',
              )
            } catch (e) {
              error('Could not create the template. ' + e.message)
            }
          }}
        >
          <Download size={16} />
          Template
        </button>
      </div>
      <small>
        Use one row per property with an approved membership.{' '}
        {ctx.v.rights.membership &&
          'For an extra identity check, fill both optional owner ID columns using CNIC, NICOP, Passport or Registration.'}{' '}
        Keep the column headings in order. To import units, enter the building code under Building reference
        and the unit number under Address / Property. Leave shared address levels blank.
      </small>
      <details>
        <summary>Allowed classes and categories</summary>
        <p>{classesFor(rules).join(' · ')}</p>
        <p>{rules.categories.join(' · ')}</p>
        <small>
          Use text for numbers that start with zero. Register joint holdings using the property form.
        </small>
      </details>
      <label className="rg-upload">
        <Upload size={19} />
        {source?.name || 'Choose workbook'}
        <input
          aria-label="Excel workbook"
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            file(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {working && <p role="status">Checking addresses, memberships and duplicates…</p>}
      {message && (
        <div className="error" role="alert">
          {message}
        </div>
      )}
      {source && (
        <>
          <div className="rg-filters">
            {['All', 'Ready', 'Duplicate', 'Error'].map((k) => (
              <button
                type="button"
                key={k}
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
          <div className="rg-preview">
            <Table headers={['Row', 'Reference / address', 'Status', 'Review']}>
              {visible.slice(page * 15, page * 15 + 15).map((r) => (
                <tr key={r.row}>
                  <td>{r.row}</td>
                  <td>
                    <b>{r.reference || '—'}</b>
                    <small>{r.address}</small>
                  </td>
                  <td>
                    <Tag tone={r.status === 'Ready' ? 'ok' : r.status === 'Duplicate' ? 'wait' : 'bad'}>
                      {r.status}
                    </Tag>
                  </td>
                  <td>{r.message}</td>
                </tr>
              ))}
            </Table>
          </div>
          {visible.length > 15 && (
            <div className="between row">
              <button type="button" className="bare" disabled={!page} onClick={() => set(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.ceil(visible.length / 15)}
              <button
                type="button"
                className="bare"
                disabled={page * 15 + 15 >= visible.length}
                onClick={() => set(page + 1)}
              >
                Next
              </button>
            </div>
          )}
          <small>Only rows marked Ready will be added. Existing properties stay unchanged.</small>
        </>
      )}
    </Form>
  )
}
