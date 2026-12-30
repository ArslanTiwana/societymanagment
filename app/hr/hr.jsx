'use client'
import { useCallback, useEffect, useState } from 'react'
import { Drawer, Panel, Table, Empty, Field, Form, Tag, stamp } from '../kit'

const DAY_PRESETS = [
  { value: 'Mon,Tue,Wed,Thu,Fri', label: 'Weekdays' },
  { value: 'Sat,Sun', label: 'Weekend' },
  { value: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun', label: 'Daily' },
]

function ApplicantForm({ data, application, busy, close, save }) {
  const [status, setStatus] = useState(application?.status || 'Applied')
  return (
    <Form
      busy={busy}
      cancel={close}
      label={status === 'Hired' ? 'Hire employee' : 'Save'}
      onSave={(f) =>
        save({
          op: 'recruit',
          id: application?.id,
          itemVersion: application?.version,
          name: f.name,
          position: f.position,
          status: f.status,
          note: f.note,
          login: f.login,
          joinedOn: f.joinedOn,
          department: f.department,
        })
      }
    >
      <Field label="Full name" name="name" placeholder="Nadia Hussain" required defaultValue={application?.full_name} />
      <Field label="Position" name="position" placeholder="Accounts clerk" required defaultValue={application?.position} />
      <label className="field">
        Status
        <select name="status" required value={status} onChange={(e) => setStatus(e.target.value)}>
          {data.options.application.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      {status === 'Hired' && (
        <>
          <Field label="Employee ID" name="login" placeholder="EMP-004" required />
          <Field label="Joined on" name="joinedOn" type="date" required />
          <Choice
            label="Department"
            name="department"
            required
            placeholder="Choose department"
            options={(data.departments || []).map((d) => ({ value: d.id, label: d.name }))}
          />
        </>
      )}
      <Field label="Note" name="note" placeholder="Interview notes" required={false} defaultValue={application?.note} />
    </Form>
  )
}

function Choice({ label, name, options, placeholder, defaultValue = '', required = false }) {
  return (
    <label className="field">
      {label}
      <select name={name} required={required} defaultValue={defaultValue}>
        {placeholder != null && (
          <option value="" disabled={required && !defaultValue}>
            {placeholder}
          </option>
        )}
        {options.map((o) => {
          const value = typeof o === 'string' ? o : o.value
          const text = typeof o === 'string' ? o : o.label
          return (
            <option key={value} value={value}>
              {text}
            </option>
          )
        })}
      </select>
    </label>
  )
}

function useOffice(ctx, resource) {
  const { society, actor } = ctx.data
  const staff = !actor.super && !!actor.kind
  const path = '/api/v1/' + resource + '/' + society.slug + '/' + (staff ? 'staff' : 'office')
  const api = useCallback(
    async (body) => {
      const r = await fetch(path, {
        method: body ? 'POST' : 'GET',
        cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await r.json().catch(() => null)
      if (!r.ok || !data) {
        const hint =
          r.status >= 500
            ? ' If this mentions a missing table, run npm run db:migrate (migrations 016–017).'
            : ''
        throw Error((data?.error || 'Unable to load.') + hint)
      }
      return data
    },
    [path],
  )
  const [v, setV] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [drawer, setDrawer] = useState(null)
  useEffect(() => {
    let live = true
    api()
      .then((data) => {
        if (live) setV(data)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
    }
  }, [api])
  async function save(payload, { stay } = {}) {
    if (!v) return
    setBusy(true)
    setError('')
    try {
      setV(await api({ version: v.version, ...payload }))
      if (!stay) setDrawer(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return { v, busy, error, drawer, setDrawer, save }
}

function Ready({ v, error, children }) {
  if (error && !v) return <Empty>{error}</Empty>
  if (!v) return <Empty>Loading…</Empty>
  return children(v)
}

function Toolbar({ children }) {
  return (
    <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {children}
    </div>
  )
}

function ConfirmRemove({ drawer, busy, error, close, save }) {
  if (drawer?.kind !== 'remove') return null
  return (
    <Drawer title={drawer.title} busy={busy} close={close} problem={error}>
      <Form busy={busy} cancel={close} label="Remove" onSave={() => save(drawer.payload)}>
        <p>{drawer.message}</p>
      </Form>
    </Drawer>
  )
}

function Remove({ allow, label, title, message, payload, open }) {
  if (!allow) return null
  return (
    <button type="button" className="bare" onClick={() => open({ kind: 'remove', title, message, payload })}>
      {label || 'Remove'}
    </button>
  )
}

function peopleOptions(data) {
  return data.people.map((p) => ({
    value: p.id,
    label: p.full_name + ' · ' + p.login,
  }))
}

function pkr(n) {
  return Number(n || 0).toLocaleString('en-PK')
}

function day(v) {
  return v ? String(v).slice(0, 10) : '—'
}

function ofPerson(rows, id) {
  return (rows || []).filter((r) => r.person === id)
}

function PersonPick({ data, locked }) {
  if (locked) return <input type="hidden" name="person" value={locked.id} />
  return (
    <Choice
      label="Employee"
      name="person"
      required
      placeholder="Choose employee"
      options={peopleOptions(data)}
    />
  )
}

function EmployeeFile({ ctx, data, person, busy, error, drawer, setDrawer, save }) {
  const open = (kind) => setDrawer({ kind, person })
  const goList = () => (ctx.go ? ctx.go('hr') : (location.hash = 'hr'))
  const self = data.rights.self
  const assignments = ofPerson(data.assignments, person.id)
  const attendance = ofPerson(data.attendance, person.id)
  const leave = ofPerson(data.leave, person.id)
  const discipline = ofPerson(data.discipline, person.id)
  const components = ofPerson(data.components, person.id)
  const overtime = ofPerson(data.overtime, person.id)
  const advances = ofPerson(data.advances, person.id)
  const payslips = ofPerson(data.payslips, person.id)
  const settlements = ofPerson(data.settlements, person.id)
  const requests = ofPerson(data.requests || [], person.id)
  const salary = components.filter((c) => c.kind !== 'Deduction').reduce((s, c) => s + Number(c.amount_pkr || 0), 0)
  const deductions = components.filter((c) => c.kind === 'Deduction').reduce((s, c) => s + Number(c.amount_pkr || 0), 0)
  return (
    <div className="stack">
      {error && <p className="error">{error}</p>}
      <Toolbar>
        {!self && (
          <button className="btn" type="button" onClick={goList}>
            All employees
          </button>
        )}
        {self && (
          <>
            <button className="btn" type="button" disabled={busy} onClick={() => save({ op: 'attend', person: person.id })}>
              Mark attendance
            </button>
            <button className="btn" type="button" onClick={() => open('leave')}>
              Request leave
            </button>
            <button className="btn" type="button" onClick={() => open('request')}>
              Request payslip or advance
            </button>
            {ctx.open && (
              <button className="btn" type="button" onClick={() => ctx.open('change', 'Change password')}>
                Change password
              </button>
            )}
          </>
        )}
        {!self && data.rights.edit && (
          <button className="btn" type="button" onClick={() => open('profile')}>
            Edit profile
          </button>
        )}
        {!self && data.rights.create && (
          <>
            <button className="btn" type="button" onClick={() => open('component')}>
              Pay component
            </button>
            <button className="btn" type="button" onClick={() => open('advance')}>
              Advance
            </button>
            <button className="btn" type="button" onClick={() => open('payslip')}>
              Issue payslip
            </button>
            <button className="btn" type="button" onClick={() => open('leave')}>
              Leave request
            </button>
            <button className="btn" type="button" onClick={() => open('discipline')}>
              Discipline
            </button>
          </>
        )}
        {!self && data.rights.edit && (
          <>
            <button className="btn" type="button" onClick={() => open('attend')}>
              Attendance
            </button>
            <button className="btn" type="button" onClick={() => open('assign')}>
              Assign shift
            </button>
            <button className="btn" type="button" onClick={() => open('overtime')}>
              Overtime
            </button>
          </>
        )}
        {!self && data.rights.approve && (
          <button className="btn" type="button" onClick={() => open('settle')}>
            Final settlement
          </button>
        )}
      </Toolbar>
      <Panel title={person.full_name}>
        <Table headers={['Field', 'Value']}>
          <tr>
            <td>Employee ID</td>
            <td>{person.login}</td>
          </tr>
          <tr>
            <td>Status</td>
            <td>
              <Tag>{person.status}</Tag>
              {person.end_date ? <small> Ends {day(person.end_date)}</small> : null}
            </td>
          </tr>
          <tr>
            <td>Position</td>
            <td>{person.job || '—'}</td>
          </tr>
          <tr>
            <td>Department</td>
            <td>{person.department || '—'}</td>
          </tr>
          <tr>
            <td>Joined</td>
            <td>{day(person.joined_on)}</td>
          </tr>
          <tr>
            <td>Phone</td>
            <td>{person.phone || '—'}</td>
          </tr>
          <tr>
            <td>CNIC</td>
            <td>{person.cnic || '—'}</td>
          </tr>
          <tr>
            <td>Address</td>
            <td>{person.address || '—'}</td>
          </tr>
          <tr>
            <td>Current pay (PKR)</td>
            <td>
              {pkr(salary)}
              {deductions ? <small> Deductions {pkr(deductions)}</small> : null}
            </td>
          </tr>
        </Table>
      </Panel>
      <Panel
        title="Salary, allowances and deductions"
        action={
          data.rights.create ? (
            <button className="bare" type="button" onClick={() => open('component')}>
              Add
            </button>
          ) : null
        }
      >
        {components.length ? (
          <Table headers={['Kind', 'Name', 'PKR', 'From', '']}>
            {components.map((c) => (
              <tr key={c.id}>
                <td>{c.kind}</td>
                <td>{c.name}</td>
                <td>{pkr(c.amount_pkr)}</td>
                <td>{day(c.effective_from)}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove component"
                    message={'Remove ' + c.name + '?'}
                    payload={{ op: 'remove', kind: 'component', id: c.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No pay components. Add a salary or allowance.</Empty>
        )}
      </Panel>
      <Panel
        title="Assigned shifts"
        action={
          data.rights.edit ? (
            <button className="bare" type="button" onClick={() => open('assign')}>
              Assign
            </button>
          ) : null
        }
      >
        {assignments.length ? (
          <Table headers={['Shift', 'Starts', 'Ends', '']}>
            {assignments.map((a) => (
              <tr key={a.id}>
                <td>{a.shift_name}</td>
                <td>{day(a.starts)}</td>
                <td>{a.ends ? day(a.ends) : '—'}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove assignment"
                    message={'Remove the assignment to ' + a.shift_name + '?'}
                    payload={{ op: 'remove', kind: 'assignment', id: a.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No shift assigned.</Empty>
        )}
      </Panel>
      <Panel
        title="Attendance"
        action={
          data.rights.edit ? (
            <button
              className="bare"
              type="button"
              disabled={busy}
              onClick={() => (self ? save({ op: 'attend', person: person.id }) : open('attend'))}
            >
              {self ? 'Mark' : 'Record'}
            </button>
          ) : null
        }
      >
        {attendance.length ? (
          <Table headers={['Date', 'Time', 'Status', 'Hours', '']}>
            {attendance.map((a) => (
              <tr key={a.id}>
                <td>{day(a.work_date)}</td>
                <td>{a.marked_at ? stamp(a.marked_at).split(' · ').pop() : '—'}</td>
                <td>{a.status}</td>
                <td>{a.hours}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove attendance"
                    message={'Remove attendance on ' + day(a.work_date) + '?'}
                    payload={{ op: 'remove', kind: 'attendance', id: a.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No attendance recorded.</Empty>
        )}
      </Panel>
      <Panel
        title="Leave"
        action={
          data.rights.create ? (
            <button className="bare" type="button" onClick={() => open('leave')}>
              Request
            </button>
          ) : null
        }
      >
        {leave.length ? (
          <Table headers={['Type', 'Dates', 'Status', '']}>
            {leave.map((l) => (
              <tr key={l.id}>
                <td>{l.kind}</td>
                <td>
                  {day(l.starts)} – {day(l.ends)}
                  <small>{l.days} days</small>
                </td>
                <td>{l.status}</td>
                <td>
                  {data.rights.approve && l.status === 'Requested' && (
                    <>
                      <button className="bare" type="button" onClick={() => save({ op: 'leaveDecide', id: l.id, status: 'Approved' })}>
                        Approve
                      </button>
                      <button className="bare" type="button" onClick={() => save({ op: 'leaveDecide', id: l.id, status: 'Rejected' })}>
                        Reject
                      </button>
                    </>
                  )}
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove leave"
                    message={'Remove this leave request?'}
                    payload={{ op: 'remove', kind: 'leave', id: l.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No leave requests.</Empty>
        )}
      </Panel>
      <Panel
        title="Requests"
        action={
          self && data.rights.create ? (
            <button className="bare" type="button" onClick={() => open('request')}>
              New request
            </button>
          ) : null
        }
      >
        {requests.length ? (
          <Table headers={['Kind', 'Amount', 'Note', 'Status', '']}>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>{r.kind}</td>
                <td>{r.amount_pkr != null ? r.amount_pkr : '—'}</td>
                <td>{r.note}</td>
                <td>{r.status}</td>
                <td>
                  {data.rights.approve && r.status === 'Requested' && (
                    <>
                      <button
                        className="bare"
                        type="button"
                        onClick={() => save({ op: 'requestDecide', id: r.id, status: 'Approved' })}
                      >
                        Approve
                      </button>
                      <button
                        className="bare"
                        type="button"
                        onClick={() => save({ op: 'requestDecide', id: r.id, status: 'Rejected' })}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove request"
                    message={'Remove this request?'}
                    payload={{ op: 'remove', kind: 'request', id: r.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No payslip or advance requests.</Empty>
        )}
      </Panel>
      <Panel title="Disciplinary records">
        {discipline.length ? (
          <Table headers={['Date', 'Type', 'Note', '']}>
            {discipline.map((d) => (
              <tr key={d.id}>
                <td>{day(d.occurred_on)}</td>
                <td>{d.kind}</td>
                <td>{d.note}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove record"
                    message={'Remove this disciplinary record?'}
                    payload={{ op: 'remove', kind: 'discipline', id: d.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No disciplinary records.</Empty>
        )}
      </Panel>
      <Panel title="Overtime">
        {overtime.length ? (
          <Table headers={['Date', 'Hours', 'PKR', '']}>
            {overtime.map((o) => (
              <tr key={o.id}>
                <td>{day(o.work_date)}</td>
                <td>{o.hours}</td>
                <td>{pkr(o.amount_pkr)}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove overtime"
                    message={'Remove overtime on ' + day(o.work_date) + '?'}
                    payload={{ op: 'remove', kind: 'overtime', id: o.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No overtime.</Empty>
        )}
      </Panel>
      <Panel title="Advances">
        {advances.length ? (
          <Table headers={['Granted', 'Amount', 'Recovered', '']}>
            {advances.map((a) => (
              <tr key={a.id}>
                <td>{day(a.granted_on)}</td>
                <td>{pkr(a.amount_pkr)}</td>
                <td>{pkr(a.recovered_pkr)}</td>
                <td>
                  <Remove
                    allow={data.rights.delete && !a.recovered_pkr}
                    open={setDrawer}
                    title="Remove advance"
                    message={'Remove this advance?'}
                    payload={{ op: 'remove', kind: 'advance', id: a.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No advances.</Empty>
        )}
      </Panel>
      <Panel title="Payslips">
        {payslips.length ? (
          <Table headers={['Period', 'Gross', 'Net', '']}>
            {payslips.map((s) => (
              <tr key={s.id}>
                <td>
                  {day(s.period_start)} – {day(s.period_end)}
                </td>
                <td>{pkr(s.gross_pkr)}</td>
                <td>{pkr(s.net_pkr)}</td>
                <td>
                  <Remove
                    allow={data.rights.delete}
                    open={setDrawer}
                    title="Remove payslip"
                    message={'Remove this payslip?'}
                    payload={{ op: 'remove', kind: 'payslip', id: s.id }}
                  />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No payslips.</Empty>
        )}
      </Panel>
      <Panel title="Final settlements">
        {settlements.length ? (
          <Table headers={['Date', 'PKR', 'Note']}>
            {settlements.map((s) => (
              <tr key={s.id}>
                <td>{day(s.settled_on)}</td>
                <td>{pkr(s.amount_pkr)}</td>
                <td>{s.note || '—'}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No settlement. Ending employment is still in Accounts & access.</Empty>
        )}
      </Panel>
    </div>
  )
}

export function HumanResources({ ctx }) {
  const { v, busy, error, drawer, setDrawer, save } = useOffice(ctx, 'hr')
  const locked = drawer?.person
  return (
    <Ready v={v} error={error}>
      {(data) => {
        const person = data.rights.self
          ? data.people[0]
          : ctx.filter && data.people.find((p) => p.id === ctx.filter)
        const openFile = (p) => {
          location.hash = 'hr/' + p.id
        }
        const missing = (data.rights.self || ctx.filter) && !person
        return (
        <div className="stack">
          {error && <p className="error">{error}</p>}
          {missing ? (
            <>
              <Empty>Employee not found.</Empty>
              {!data.rights.self && (
                <button className="btn" type="button" onClick={() => (ctx.go?.length >= 2 ? ctx.go('hr') : (location.hash = 'hr'))}>
                  All employees
                </button>
              )}
            </>
          ) : person ? (
            <EmployeeFile
              ctx={ctx}
              data={data}
              person={person}
              busy={busy}
              error={error}
              drawer={drawer}
              setDrawer={setDrawer}
              save={save}
            />
          ) : (
            <>
          <Toolbar>
            {data.rights.create && (
              <>
                <button className="btn" onClick={() => setDrawer({ kind: 'recruit' })}>
                  New applicant
                </button>
                <button className="btn" onClick={() => setDrawer({ kind: 'shift' })}>
                  Add shift
                </button>
              </>
            )}
          </Toolbar>
          <Panel title="Employees">
            {data.people.length ? (
              <Table headers={['Name', 'ID', 'Position', 'Department', '']}>
                {data.people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.full_name}
                      <small>{p.status}</small>
                    </td>
                    <td>{p.login}</td>
                    <td>{p.job || '—'}</td>
                    <td>{p.department || '—'}</td>
                    <td>
                      <button className="bare" type="button" onClick={() => openFile(p)}>
                        Profile
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No employees in the registry.</Empty>
            )}
          </Panel>
          <Panel title="Recruitment">
            {data.applications.length ? (
              <Table headers={['Applicant', 'Position', 'Status', '']}>
                {data.applications.map((a) => (
                  <tr key={a.id}>
                    <td>{a.full_name}</td>
                    <td>{a.position}</td>
                    <td>
                      <Tag>{a.status}</Tag>
                    </td>
                    <td>
                      {data.rights.create && a.status !== 'Hired' && a.status !== 'Rejected' && (
                        <button className="bare" onClick={() => setDrawer({ kind: 'hire', application: a })}>
                          Hire
                        </button>
                      )}
                      {data.rights.edit && a.status !== 'Hired' && (
                        <button className="bare" onClick={() => setDrawer({ kind: 'recruit', application: a })}>
                          Update
                        </button>
                      )}
                      <Remove
                        allow={data.rights.delete && a.status !== 'Hired'}
                        open={setDrawer}
                        title="Remove application"
                        message={'Remove the application for ' + a.full_name + '?'}
                        payload={{ op: 'remove', kind: 'application', id: a.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No applications.</Empty>
            )}
          </Panel>
          <Panel title="Shifts">
            {data.shifts.length ? (
              <Table headers={['Shift', 'Days', 'Hours', '']}>
                {data.shifts.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{(s.days || []).join(', ')}</td>
                    <td>
                      {String(s.starts).slice(0, 5)}–{String(s.ends).slice(0, 5)}
                    </td>
                    <td>
                      <Remove
                        allow={data.rights.delete}
                        open={setDrawer}
                        title="Remove shift"
                        message={'Remove ' + s.name + '? Assignments for this shift will also be removed.'}
                        payload={{ op: 'remove', kind: 'shift', id: s.id }}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty>No shifts.</Empty>
            )}
          </Panel>
            </>
          )}
          {drawer?.kind === 'recruit' && (
            <Drawer
              title={drawer.application ? 'Update application' : 'New applicant'}
              busy={busy}
              close={() => setDrawer(null)}
              problem={error}
            >
              <ApplicantForm
                data={data}
                application={drawer.application}
                busy={busy}
                close={() => setDrawer(null)}
                save={save}
              />
            </Drawer>
          )}
          {drawer?.kind === 'hire' && (
            <Drawer title={'Hire · ' + drawer.application.full_name} busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Create employee"
                onSave={(f) =>
                  save({
                    op: 'hire',
                    id: drawer.application.id,
                    login: f.login,
                    joinedOn: f.joinedOn,
                    department: f.department,
                  })
                }
              >
                <Field label="Employee ID" name="login" placeholder="EMP-004" required />
                <Field label="Joined on" name="joinedOn" type="date" required />
                <Choice
                  label="Department"
                  name="department"
                  required
                  placeholder="Choose department"
                  options={(data.departments || []).map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'profile' && (
            <Drawer title={'Profile · ' + drawer.person.full_name} busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save profile"
                onSave={(f) =>
                  save({
                    op: 'profile',
                    person: drawer.person.id,
                    phone: f.phone,
                    cnic: f.cnic,
                    address: f.address,
                    joinedOn: f.joinedOn || undefined,
                    department: f.department,
                  })
                }
              >
                <Field label="Phone" name="phone" placeholder="051-0000002" required={false} defaultValue={drawer.person.phone || ''} />
                <Field label="CNIC" name="cnic" placeholder="00000-0000000-0" required={false} defaultValue={drawer.person.cnic || ''} />
                <Field label="Address" name="address" placeholder="Staff housing" required={false} defaultValue={drawer.person.address || ''} />
                <Field label="Joined on" name="joinedOn" type="date" required={false} defaultValue={drawer.person.joined_on || ''} />
                <Choice
                  label="Department"
                  name="department"
                  required
                  placeholder="Choose department"
                  defaultValue={drawer.person.department_id || ''}
                  options={(data.departments || []).map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'shift' && (
            <Drawer title="New shift" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'shift', name: f.name, days: f.days.split(','), starts: f.starts, ends: f.ends })}
              >
                <Field label="Name" name="name" placeholder="Day shift" required />
                <Choice label="Days" name="days" defaultValue="Mon,Tue,Wed,Thu,Fri" options={DAY_PRESETS} />
                <Field label="Starts" name="starts" type="time" defaultValue="08:00" required />
                <Field label="Ends" name="ends" type="time" defaultValue="16:00" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'assign' && (
            <Drawer title="Assign shift" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Assign"
                onSave={(f) => save({ op: 'assign', person: f.person, shiftId: f.shiftId, starts: f.starts, ends: f.ends || undefined })}
              >
                <PersonPick data={data} locked={locked} />
                <Choice
                  label="Shift"
                  name="shiftId"
                  required
                  placeholder="Choose shift"
                  options={data.shifts.map((s) => ({ value: s.id, label: s.name }))}
                />
                <Field label="Starts" name="starts" type="date" required />
                <Field label="Ends" name="ends" type="date" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'attend' && (
            <Drawer title="Attendance" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'attend',
                    person: f.person,
                    date: f.date,
                    status: f.status,
                    hours: Number(f.hours || 0),
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Date" name="date" type="date" required />
                <Choice label="Status" name="status" defaultValue="Present" options={data.options.attendance} />
                <Field label="Hours" name="hours" type="number" defaultValue="8" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'request' && (
            <Drawer title="Request" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Submit"
                onSave={(f) =>
                  save({
                    op: 'request',
                    person: f.person,
                    kind: f.kind,
                    amount: f.amount ? Number(f.amount) : undefined,
                    note: f.note,
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Choice label="Type" name="kind" defaultValue="Payslip" options={data.options.request} />
                <Field label="Amount (PKR)" name="amount" type="number" required={false} />
                <Field label="Note" name="note" placeholder="Period or reason" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'leave' && (
            <Drawer title="Leave request" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Submit"
                onSave={(f) =>
                  save({
                    op: 'leave',
                    person: f.person,
                    kind: f.kind,
                    starts: f.starts,
                    ends: f.ends,
                    days: Number(f.days),
                    note: f.note,
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Choice label="Type" name="kind" defaultValue="Annual" options={data.options.leave} />
                <Field label="Starts" name="starts" type="date" required />
                <Field label="Ends" name="ends" type="date" required />
                <Field label="Days" name="days" type="number" defaultValue="1" required />
                <Field label="Note" name="note" placeholder="Reason" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'discipline' && (
            <Drawer title="Disciplinary record" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) => save({ op: 'discipline', person: f.person, date: f.date, kind: f.kind, note: f.note })}
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Date" name="date" type="date" required />
                <Choice label="Type" name="kind" defaultValue="Warning" options={data.options.discipline} />
                <Field label="Note" name="note" placeholder="Summary" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'component' && (
            <Drawer title="Pay component" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'component',
                    person: f.person,
                    kind: f.kind,
                    name: f.name,
                    amount: Number(f.amount),
                    effectiveFrom: f.effectiveFrom,
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Choice label="Kind" name="kind" defaultValue="Salary" options={data.options.pay} />
                <Field label="Name" name="name" placeholder="Basic salary" required />
                <Field label="Amount (PKR)" name="amount" type="number" required />
                <Field label="Effective from" name="effectiveFrom" type="date" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'overtime' && (
            <Drawer title="Overtime" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Save"
                onSave={(f) =>
                  save({
                    op: 'overtime',
                    person: f.person,
                    date: f.date,
                    hours: Number(f.hours),
                    amount: Number(f.amount),
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Date" name="date" type="date" required />
                <Field label="Hours" name="hours" type="number" required />
                <Field label="Amount (PKR)" name="amount" type="number" required />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'advance' && (
            <Drawer title="Salary advance" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Grant"
                onSave={(f) => save({ op: 'advance', person: f.person, amount: Number(f.amount), date: f.date, note: f.note })}
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Amount (PKR)" name="amount" type="number" required />
                <Field label="Granted on" name="date" type="date" required />
                <Field label="Note" name="note" placeholder="Ramadan advance" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'payslip' && (
            <Drawer title="Issue payslip" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Issue"
                onSave={(f) =>
                  save({
                    op: 'payslip',
                    person: f.person,
                    starts: f.starts,
                    ends: f.ends,
                    recover: Number(f.recover || 0),
                  })
                }
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Period start" name="starts" type="date" required />
                <Field label="Period end" name="ends" type="date" required />
                <Field label="Advance recovery (PKR)" name="recover" type="number" defaultValue="0" required={false} />
              </Form>
            </Drawer>
          )}
          {drawer?.kind === 'settle' && (
            <Drawer title="Final settlement" busy={busy} close={() => setDrawer(null)} problem={error}>
              <Form
                busy={busy}
                cancel={() => setDrawer(null)}
                label="Record"
                onSave={(f) => save({ op: 'settle', person: f.person, date: f.date, amount: Number(f.amount), note: f.note })}
              >
                <PersonPick data={data} locked={locked} />
                <Field label="Settled on" name="date" type="date" required />
                <Field label="Amount (PKR)" name="amount" type="number" required />
                <Field label="Note" name="note" placeholder="Does not end employment" required={false} />
              </Form>
            </Drawer>
          )}
          <ConfirmRemove drawer={drawer} busy={busy} error={error} close={() => setDrawer(null)} save={save} />
        </div>
        )
      }}
    </Ready>
  )
}