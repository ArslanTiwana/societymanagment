import { useEffect, useState } from 'react'
import { FileText, Upload, Download } from 'lucide-react'
import { Empty, Field, Form, Panel, Line, Tag, stamp } from '../kit'
import { docTypes, formats, chunkSize, maxBytes } from '../../lib/land/options.mjs'

export async function request(path, b, signal, method = 'POST') {
  const res = await fetch(
    path,
    b
      ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), signal }
      : { signal, cache: 'no-store' },
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(body.error || 'Unable to reach the land register.')
  return body
}
async function fetchBlob(path, f, signal) {
  const chunks = []
  for (let i = 0; i * chunkSize < f.bytes; i++) {
    const { data } = await request(path + '?file=' + f.id + '&part=' + i, null, signal)
    chunks.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
  }
  return new Blob(chunks, { type: f.mime })
}
async function send(path, f, data, progress) {
  if (!f || !formats.includes(f.type) || f.size > maxBytes || !f.size)
    throw Error('Choose a PDF, JPEG, WebP or PNG up to 32 MB.')
  const { id } = await request(path, {
    ...data,
    op: 'begin',
    filename: f.name,
    mime: f.type,
    bytes: f.size,
  })
  for (let i = 0; i * chunkSize < f.size; i++) {
    const bytes = new Uint8Array(await f.slice(i * chunkSize, (i + 1) * chunkSize).arrayBuffer())
    let text = ''
    for (let j = 0; j < bytes.length; j += 32768)
      text += String.fromCharCode(...bytes.subarray(j, j + 32768))
    await request(path, { op: 'chunk', id, part: i, data: btoa(text) })
    progress(Math.min(99, Math.floor((((i + 1) * chunkSize) / f.size) * 100)))
  }
  await request(path, { op: 'finish', id })
  return id
}
export function UploadForm({ ctx, parcel }) {
  const [file, pick] = useState(null),
    [pct, progress] = useState(0)
  const { rights } = ctx.v
  return (
    <Form
      {...ctx.form}
      label="Upload original"
      onSave={(b) =>
        ctx.perform(async () => {
          const id = await send(
            ctx.path,
            file,
            { ...b, parcel: parcel?.id, kind: parcel ? b.kind : 'Master plan' },
            progress,
          )
          return (v) =>
            ctx.open(
              'Document',
              v.files.find((f) => f.id === id),
            )
        }, 'Original saved')
      }
    >
      <p>
        {parcel
          ? parcel.label
          : 'Every upload is saved separately. Preview it, then choose where it sits on the map.'}
      </p>
      {parcel && (
        <label className="field">
          Document type
          <select name="kind">
            {docTypes
              .slice(1)
              .filter((k) => k === 'Survey' || (k === 'Dispute' ? rights.disputes : rights.ownership))
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
        </label>
      )}
      <Field
        label="Title"
        name="title"
        maxLength={120}
        placeholder={parcel ? 'Document name' : 'Master plan · Revision A'}
      />
      <Field label="Reference or approval number" name="reference" required={false} />
      <Field
        label="Original document"
        type="file"
        accept={formats.join(',')}
        hint="PDF, PNG, JPEG or WebP · up to 32 MB"
        onChange={(e) => pick(e.target.files[0])}
      />
      {ctx.busy && <progress max="100" value={pct} />}
    </Form>
  )
}
export function usePlan(path, file, page) {
  const [source, put] = useState({}),
    [render, set] = useState({})
  useEffect(() => {
    if (!file) return
    const ctrl = new AbortController()
    let url, task
    ;(async () => {
      try {
        const blob = await fetchBlob(path, file, ctrl.signal)
        if (ctrl.signal.aborted) return
        url = URL.createObjectURL(blob)
        if (file.mime !== 'application/pdf') {
          const img = new Image()
          img.src = url
          await img.decode()
          if (!ctrl.signal.aborted) put({ id: file.id, url, pages: 1 })
          return
        }
        const pdf = await import('pdfjs-dist/build/pdf.mjs')
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString()
        const data = await blob.arrayBuffer()
        if (ctrl.signal.aborted) return
        task = pdf.getDocument({ data, isEvalSupported: false })
        const doc = await task.promise
        if (!ctrl.signal.aborted) put({ id: file.id, url, doc, pages: doc.numPages })
      } catch (e) {
        if (!ctrl.signal.aborted)
          put({ id: file.id, url, error: 'Preview unavailable. Check the file or download the original.' })
      }
    })()
    return () => {
      ctrl.abort()
      task?.destroy()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, file?.id])
  useEffect(() => {
    if (!source.doc || source.id !== file?.id) return
    let dead = false,
      job,
      url
    ;(async () => {
      try {
        const sheet = await source.doc.getPage(page)
        if (dead) return
        const base = sheet.getViewport({ scale: 1 })
        const viewport = sheet.getViewport({ scale: Math.min(4096 / Math.max(base.width, base.height), 5) })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        job = sheet.render({ canvasContext: canvas.getContext('2d'), viewport })
        await job.promise
        canvas.toBlob((blob) => {
          if (!dead && blob) {
            url = URL.createObjectURL(blob)
            set({ id: source.id, page, url })
          }
        })
      } catch {
        if (!dead) set({ id: source.id, page, error: 'Cannot display this page.' })
      }
    })()
    return () => {
      dead = true
      job?.cancel()
      if (url) URL.revokeObjectURL(url)
    }
  }, [source, file?.id, page])
  if (!file || file.id !== source.id) return {}
  const ready = source.doc ? (render.id === source.id && render.page === page ? render : {}) : source
  return { url: source.url, src: ready.error ? null : ready.url, pages: source.pages, error: ready.error }
}
export function Document({ ctx, file }) {
  const [page, go] = useState(file.alignment.page),
    [zoom, scale] = useState(1)
  const { src, url, error, pages } = usePlan(ctx.path, file, page)
  const plan = file.kind === 'Master plan'
  return (
    <div className="stack">
      <div>
        <h3>{file.title}</h3>
        <p>
          {file.reference} · {file.kind} · {Math.ceil(file.bytes / 1024)} KB
        </p>
        <small>
          {stamp(file.published_at)} · {file.uploaded_by}
        </small>
      </div>
      <div className="row wrap">
        {pages > 1 && (
          <>
            <button disabled={page <= 1} className="btn small" onClick={() => go(page - 1)}>
              Previous
            </button>
            {page} / {pages}
            <button disabled={page >= pages} className="btn small" onClick={() => go(page + 1)}>
              Next
            </button>
          </>
        )}
        <button className="btn small" onClick={() => scale(zoom === 4 ? 1 : zoom * 2)}>
          Zoom · {zoom}×
        </button>
      </div>
      <div className="lm-doc">
        {src ? (
          <img alt={file.title} style={{ width: zoom * 100 + '%', maxWidth: 'none' }} src={src} />
        ) : (
          error || 'Reading document…'
        )}
      </div>
      <div className="row wrap">
        {url && (
          <a
            className="btn"
            download={file.filename.replace(/\.[^.]*$/, '') + '.' + file.mime.split('/')[1]}
            href={url}
          >
            <Download size={16} />
            Download
          </a>
        )}
        {plan && src && ctx.v.rights.edit && (
          <button className="btn dark" onClick={() => ctx.showMap({ plan: file.id, page })}>
            Align on map
          </button>
        )}
      </div>
      {plan && ctx.v.active_plan === file.id && ctx.v.rights.edit && (
        <button className="bare" onClick={() => ctx.save({ op: 'plan', id: null })}>
          Remove overlay and keep original
        </button>
      )}
    </div>
  )
}
export function Archive({ ctx }) {
  const { plans, active_plan, rights } = ctx.v
  return (
    <Panel
      title={'Master plans · ' + plans.length}
      action={
        rights.create && (
          <button onClick={() => ctx.open('Upload plan')} className="btn">
            <Upload size={16} />
            Upload plan
          </button>
        )
      }
    >
      {plans.length ? (
        plans.map((f) => (
          <Line
            key={f.id}
            icon={FileText}
            title={f.title}
            onClick={() => ctx.open('Document', f)}
            sub={[f.reference, f.filename, stamp(f.published_at)].filter(Boolean).join(' · ')}
          >
            {f.id === active_plan && <Tag tone="good">On map</Tag>}
          </Line>
        ))
      ) : (
        <Empty>
          Upload an original plan, preview it and align it under the editable layers. Earlier versions stay
          here.
        </Empty>
      )}
    </Panel>
  )
}
