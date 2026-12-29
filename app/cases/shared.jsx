'use client'
import { useState } from 'react'
import { Paperclip, X } from 'lucide-react'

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
export function Note({ children }) {
  return <div className="cs-note">{children}</div>
}
export function Facts({ rows }) {
  return (
    <dl className="cs-facts">
      {rows.filter(Boolean).map(([label, value], i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Uploads({ value, onChange, labels = [] }) {
  const [error, fail] = useState(''),
    [loading, wait] = useState(false)
  const options = [...new Set([...labels, 'Other'])]
  const [choice, pick] = useState('')
  const selected = options.includes(choice)
    ? choice
    : options.find((x) => !value.some((d) => d.label === x)) || options[0]
  async function read(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    fail('')
    if (value.length >= 12 || value.reduce((s, f) => s + f.size, file.size) > 2800000)
      return fail('Attach up to 12 files and 2.8 MB per submission.')
    wait(true)
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = reject
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(file)
      })
      onChange([...value, { data, label: selected, name: file.name, size: file.size }])
      pick('')
    } catch {
      fail('Could not read this document.')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="case-box cs-upload">
      <b>Supporting documents</b>
      {labels.length > 0 && (
        <Select label="Document type" value={selected} onChange={(e) => pick(e.target.value)}>
          {options.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </Select>
      )}
      <label className="btn cs-add">
        <Paperclip size={16} />
        {loading ? 'Reading file…' : 'Attach document'}
        <input
          aria-label="Attach document"
          type="file"
          disabled={loading}
          accept=".pdf,.png,.jpg,.jpeg"
          onChange={read}
        />
      </label>
      <small>PDF, PNG or JPEG · Up to 2.8 MB combined</small>
      {value.map((doc, i) => (
        <div className="between" key={i}>
          <span>
            {doc.label}
            <small>{doc.name}</small>
          </span>
          <button
            type="button"
            className="ico"
            aria-label={'Remove ' + doc.name}
            onClick={() => onChange(value.filter((_, j) => i !== j))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
    </div>
  )
}
