import { Invalid, check } from './validation.mjs'

export function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
export async function body(req, max = 220000) {
  const expected =
    process.env.APP_ORIGIN ||
    (process.env.VERCEL ? 'https:' : new URL(req.url).protocol) + '//' + req.headers.get('host')
  check(
    req.headers.get('origin') === expected &&
      req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json',
    'Invalid request origin or format.',
    403,
  )

  check(Number(req.headers.get('content-length')) <= max, 'Request too large.', 413)
  let raw = ''
  if (req.body) {
    const decoder = new TextDecoder()
    for await (const chunk of req.body) {
      raw += decoder.decode(chunk, { stream: true })
      check(raw.length <= max, 'Request too large.', 413)
    }
    raw += decoder.decode()
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Invalid('Invalid JSON.', 400)
  }
  check(data && typeof data === 'object' && !Array.isArray(data))
  return data
}
export function failure(error) {
  if (error instanceof Invalid) return json({ error: error.message }, error.status)
  if (
    error.code === '23505' ||
    error.code === 'P2002' ||
    (error.code === 'P2010' &&
      (error.meta?.code === '23505' || error.meta?.driverAdapterError?.cause?.originalCode === '23505'))
  )
    return json({ error: 'That name, path or identifier has already been used.' }, 409)
  console.error('Application error', error.code || error.name)
  return json({ error: 'Service temporarily unavailable. Please try again.' }, 503)
}
