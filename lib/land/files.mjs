import { one } from '../data.mjs'
import { check, line } from '../validation.mjs'
import { key, deny, number } from '../access/core.mjs'
import { docTypes, formats, chunkSize, maxBytes, registration } from './options.mjs'

export function readable(rights, kind) {
  return (
    kind === 'Master plan' ||
    (rights.records && (kind === 'Survey' || (kind === 'Dispute' ? rights.disputes : rights.ownership)))
  )
}
export function alignment(a) {
  const bounded = (x, min, max) => {
    check(Number.isFinite(x) && x >= min && x <= max, 'Check plan position, scale and rotation.')
    return x
  }
  check(a)
  return {
    x: bounded(a.x, -10000, 10000),
    y: bounded(a.y, -10000, 10000),
    scale: bounded(a.scale, 0.02, 30),
    angle: bounded(a.angle, -360, 360),
    page: number(a.page, 1, 10000),
  }
}
function signature(bytes, mime) {
  const code = bytes.subarray(0, 12).toString('hex')
  return [
    code.startsWith('255044462d'),
    code.startsWith('89504e470d0a1a0a'),
    code.startsWith('ffd8ff'),
    code.startsWith('52494646') && code.endsWith('57454250'),
  ][formats.indexOf(mime)]
}
export async function filePart(ctx, q) {
  const { db, slug, rights } = ctx
  const f = await one(
    db,
    `SELECT kind FROM land_files WHERE society=$1 AND id=$2 AND published_at IS NOT NULL`,
    [slug, key(q.file)],
  )
  deny(f && readable(rights, f.kind))
  const chunk = await one(
    db,
    'SELECT content FROM land_chunks WHERE society=$1 AND file_id=$2 AND part=$3',
    [slug, q.file, number(Number(q.part), 0, Math.floor(maxBytes / chunkSize))],
  )
  check(chunk, 'Part unavailable.', 404)
  return { data: Buffer.from(chunk.content).toString('base64') }
}
export async function upload(ctx, b) {
  const { db, slug, actor, rights } = ctx
  deny(rights.create)
  if (b.op === 'begin') {
    check(docTypes.includes(b.kind) && formats.includes(b.mime), 'Use a PDF, PNG, JPEG or WebP file.')
    deny(readable(rights, b.kind))
    const parcel = b.kind === 'Master plan' ? null : key(b.parcel)
    if (parcel)
      check(
        await one(db, 'SELECT id FROM land_parcels WHERE society=$1 AND id=$2', [slug, parcel]),
        'Parcel not found.',
      )
    await db.query(
      "DELETE FROM land_files WHERE society=$1 AND published_at IS NULL AND created_at<now()-interval '1 day'",
      [slug],
    )
    return one(
      db,
      `INSERT INTO land_files(society,parcel,kind,title,reference,filename,mime,bytes,author,uploaded_by,alignment) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        slug,
        parcel,
        b.kind,
        line(b.title, 'Title', 120),
        b.reference ? line(b.reference, 'Reference') : null,
        line(b.filename, 'Filename', 255),
        b.mime,
        number(b.bytes, 12, maxBytes),
        actor.id,
        actor.login,
        registration,
      ],
    )
  }
  const f = await one(
    db,
    'SELECT * FROM land_files WHERE society=$1 AND id=$2 AND author=$3 AND published_at IS NULL FOR UPDATE',
    [slug, key(b.id), actor.id],
  )
  deny(f && readable(rights, f.kind))
  const parts = Math.ceil(f.bytes / chunkSize)
  if (b.op === 'chunk') {
    const i = number(b.part, 0, parts - 1)
    check(typeof b.data === 'string')
    const content = Buffer.from(b.data, 'base64')
    check(
      content.length === Math.min(chunkSize, f.bytes - i * chunkSize) &&
        content.toString('base64') === b.data,
      'Invalid upload size.',
    )
    if (i === 0) check(signature(content, f.mime), 'The document does not match its file type.')
    await db.query(
      'INSERT INTO land_chunks VALUES ($1,$2,$3,$4) ON CONFLICT(society,file_id,part) DO UPDATE SET content=$4',
      [slug, f.id, i, content],
    )
    return { ok: true }
  }
  const count = await one(
    db,
    'SELECT count(*)::int AS n FROM land_chunks WHERE society=$1 AND file_id=$2',
    [slug, f.id],
  )
  check(count.n === parts, 'Upload is incomplete.')
  await db.query('UPDATE land_files SET published_at=now() WHERE society=$1 AND id=$2', [slug, f.id])
  await ctx.record('Upload ' + f.kind, f.id, null, { title: f.title })
  return { ok: true }
}
