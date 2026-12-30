import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { localDb } from './local-db.mjs'

const { url, credentials, close } = await localDb()
const port = '3417'
const base = 'http://127.0.0.1:' + port
const api = base + '/api/v1'
const app = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_DIRECT: '', APP_ORIGIN: base },
  },
)
const request = (path, method, payload, cookie, origin = base) =>
  fetch(api + path, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie || '' },
    body: JSON.stringify(payload),
  })
try {
  for (let round = 0; round < 80; round++) {
    if (app.exitCode != null) throw Error('Test server exited')
    try {
      if ((await fetch(base)).ok) break
    } catch {}
    await wait(200)
  }
  assert.match(await (await fetch(base + '/foechs')).text(), /FOECHS/)
  assert.equal((await fetch(base + '/missing')).status, 404)
  assert.equal((await fetch(api + '/workspace')).status, 401)
  const change = { name: 'Housing Office', revision: 1 }
  assert.equal((await request('/platform', 'PATCH', change)).status, 401)
  const login = await request('/session', 'POST', credentials)
  assert.equal(login.status, 200)
  assert.match(login.headers.get('set-cookie'), /HttpOnly/i)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  assert.equal((await request('/platform', 'PATCH', change, cookie, 'https://example.org')).status, 403)
  assert.equal((await request('/platform', 'PATCH', change, cookie)).status, 200)
  const page = await fetch(base, { headers: { Cookie: cookie } })
  assert.match(await page.text(), /Housing Office/)
  const office = await fetch(base + '/foechs', { headers: { Cookie: cookie } })
  const markup = await office.text()
  assert.match(markup, /Accounts &amp; access/)
  assert.match(markup, /Approvals/)
  assert.match(markup, /Complaints/)
  assert.match(markup, /Billing &amp; dues/)
  assert.match(markup, /HR &amp; payroll/)
  assert.match(markup, /Reports/)
  assert.match(markup, /All modules/)
  assert.match(markup, /nav-group-items/)
  assert.doesNotMatch(markup, /Back to overview/)
  const accounts = await fetch(api + '/access/foechs/office', { headers: { Cookie: cookie } })
  assert.equal(accounts.status, 200)
  assert.equal((await accounts.json()).society.slug, 'foechs')
  const legacy = await fetch(base + '/foechs/accounts', { headers: { Cookie: cookie }, redirect: 'manual' })
  assert.match(legacy.headers.get('location'), /\/foechs#accounts\/owners$/)
  assert.equal((await request('/platform', 'PATCH', change, cookie)).status, 409)
  assert.equal((await request('/session', 'DELETE', {}, cookie)).status, 200)
  assert.equal((await request('/platform', 'PATCH', change, cookie)).status, 401)
  const after = await fetch(base)
  assert.match(await after.text(), /Housing Office/)
  console.log('PASS — Login, rename, rendered name, conflicts, logout and authorization.')
} finally {
  if (app.exitCode == null) {
    const exited = once(app, 'exit')
    app.kill()
    await exited
  }
  await close()
}
