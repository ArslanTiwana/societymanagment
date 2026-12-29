import test from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../scripts/local-db.mjs'
import { install } from '../lib/install.mjs'
import { signIn } from '../lib/data.mjs'
import { mutate, workspace } from '../lib/societies.mjs'
import { command, inspect } from '../lib/access/service.mjs'
import { generate, openSession } from '../lib/access/core.mjs'
import { membership } from '../lib/membership/service.mjs'
import { registry } from '../lib/registry/service.mjs'
import { columns } from '../lib/registry/options.mjs'

const denied = (fn) => assert.rejects(fn, (err) => err.status === 403)
const conflict = (fn) => assert.rejects(fn, (err) => err.status === 409)
const invalid = (fn) => assert.rejects(fn, (err) => [404, 409, 422].includes(err.status))
const individual = {
  type: 'Individual',
  name: 'Test Applicant',
  idType: 'CNIC',
  identity: '99999-7654321-2',
  representatives: [],
}
const passport = {
  type: 'Individual',
  name: 'Second Applicant',
  idType: 'Passport',
  identity: 'ZZ7000182',
  representatives: [],
}

test('Membership approval, identity checks and property access across offices', async (t) => {
  const { db, credentials, close } = await localDb()
  t.after(close)
  const root = await signIn(db, credentials)
  const slug = 'north'
  const officer = { username: 'NorthOffice', password: generate() }
  await mutate(db, root, 'societies', {
    slug,
    profile: { name: 'North', city: 'Islamabad', address: 'Main office' },
    ...officer,
  })
  const local = await signIn(db, { society: slug, ...officer })
  const get = (body = null, query = {}) => membership(db, slug, 'office', local, query, body)
  const detail = (item) => get(null, { item })
  const member = async (id) => (await get()).members.find((m) => m.id === id)
  const submit = async (op, fields = {}) => get({ op, ...fields, version: (await get()).version })
  const office = () => inspect(db, slug, 'office', local)
  const accounts = async (op, fields) =>
    command(db, slug, 'office', local, { op, ...fields, version: (await office()).version })
  const register = (body = null) => registry(db, slug, 'office', local, {}, body)
  const enter = async (op, fields) => register({ op, ...fields, version: (await register()).version })
  const toggle = async (state) =>
    mutate(db, root, 'societies/' + slug + '/modules', {
      code: '07',
      state,
      revision: (await workspace(db, root, slug)).society.revision,
    })
  const check = (idType, identity, id) => submit('check', { idType, identity, id })
  const digits = individual.identity.replaceAll('-', '')
  await denied(() => membership(db, 'foechs', 'office', local))
  await accounts('numbers', { prefix: 'N-', next_number: 21, step: 3, digits: 4 })
  const before = await get()
  assert.equal(before.suggested, 'N-0021')
  await invalid(() => submit('apply', { ...individual, identity: '12345' }))
  await invalid(() => submit('apply', { ...individual, idType: 'Registration' }))
  const { id: first } = await submit('apply', individual)
  const pending = await member(first)
  assert.equal(pending.status, 'Pending')
  assert.equal(pending.login, null)
  assert.equal((await get()).suggested, before.suggested)
  assert(!(await office()).members.some((p) => p.id === first))
  assert(!(await register()).members.some((p) => p.id === first))
  const openCase = async () =>
    (await workspace(db, root, slug)).work.filter((w) => w.membership_id === first && !w.resolved_at)
  const queue = await openCase()
  assert.equal(queue.length, 1)
  assert.equal(queue[0].module, '07')
  assert(!JSON.stringify(queue).includes(digits))
  await conflict(async () =>
    mutate(db, root, 'societies/' + slug + '/work', {
      revision: (await workspace(db, root, slug)).society.revision,
      operation: 'resolve',
      id: queue[0].id,
      resolution: 'Generic closure',
    }),
  )
  await conflict(() => toggle('Paused'))
  await conflict(() => toggle('Disabled'))
  await conflict(() => get({ op: 'approve', id: first, version: before.version }))

  // Formatting and document type do not evade same-society duplicate checks.
  const found = await check('NICOP', digits)
  assert.equal(found.match.id, first)
  assert.equal((await check('CNIC', digits, first)).match, null)
  await invalid(() =>
    submit('apply', { ...individual, name: 'Different name', idType: 'NICOP', identity: digits }),
  )
  assert.equal((await get()).members.length, 1)
  await submit('reject', { id: first, reason: 'Check spelling' })
  assert.equal((await member(first)).status, 'Rejected')
  assert.equal((await member(first)).reason, 'Check spelling')
  assert.equal((await openCase()).length, 0)
  await invalid(() => submit('approve', { id: first }))
  await submit('edit', { id: first, ...individual, name: 'Corrected name' })
  assert.equal((await member(first)).status, 'Pending')
  assert.equal((await openCase()).length, 1)
  await submit('approve', { id: first })
  assert.equal((await openCase()).length, 0)
  const approved = await member(first)
  assert.equal(approved.name, 'Corrected name')
  assert.equal(approved.status, 'Approved')
  assert.equal(approved.login, before.suggested)
  assert.equal(approved.issued, false)
  assert.equal((await get()).suggested, 'N-0024')
  assert.deepEqual((await get()).properties, [])
  assert.equal((await detail(first)).identity.replaceAll('-', ''), digits)
  assert(
    !JSON.stringify(await get())
      .replaceAll('-', '')
      .includes(digits),
  )
  assert((await detail(first)).history.length >= 3)
  await invalid(() => submit('approve', { id: first }))
  await invalid(() => submit('reject', { id: first }))
  await invalid(() => accounts('issueOwner', { id: first, password: generate() }))

  const { id: second } = await submit('apply', passport)
  assert.equal((await check('Passport', passport.identity.toLowerCase())).match.id, second)
  await invalid(() => submit('edit', { id: second, ...individual }))
  await invalid(() => submit('approve', { id: second, login: approved.login.toLowerCase() }))
  assert.equal((await member(second)).status, 'Pending')
  await submit('approve', { id: second, login: 'N-MANUAL' })
  assert.equal((await member(second)).login, 'N-MANUAL')
  assert.equal((await get()).suggested, 'N-0024')

  // An entity can appoint an existing individual. Its holdings stay on its own account.
  const rep = { name: approved.name, idType: 'CNIC', identity: digits, role: 'Director' }
  const company = {
    name: 'Example Holdings',
    type: 'Company',
    idType: 'Registration',
    identity: 'REG-7009',
    representatives: [rep],
  }
  await invalid(() => submit('apply', { ...company, representatives: [] }))
  await invalid(() => submit('apply', { ...company, representatives: [rep, { ...rep, idType: 'NICOP' }] }))
  const { id: business } = await submit('apply', company)
  await submit('approve', { id: business })
  assert.equal((await detail(business)).representatives[0].member, first)
  assert.equal((await check('Registration', 'reg-7009')).match.id, business)
  await invalid(() => submit('apply', { ...company, type: 'Organization', identity: 'reg-7009' }))
  await invalid(() => submit('edit', { ...passport, id: business, identity: 'ZZ1234567' }))
  const plot = (num, holder, shares) =>
    enter('property', {
      reference: 'N-' + num,
      kind: 'Plot',
      size: '10 marla',
      type: 'Residential',
      location: { Block: 'C', Street: '3', Property: 'Plot ' + num },
      holder,
      shares,
    })
  const { id: commercial } = await plot(300, business)
  const { id: personal } = await plot(301, first)
  const shares = [
    { id: first, share: 6500 },
    { id: second, share: 3500 },
  ]
  const { id: joint } = await plot(302, first, shares)
  const holding = async (id) => (await get()).properties.find((p) => p.id === id)
  const original = await holding(joint)
  assert.deepEqual(original.shares, { [first]: 6500, [second]: 3500 })
  await invalid(() => accounts('issueOwner', { id: second, password: generate() }))
  const password = generate()
  await accounts('issueOwner', { id: first, password })
  const token = await openSession(db, slug, 'resident', { username: approved.login, password })
  const resident = () => inspect(db, slug, 'resident', token)
  const visible = async () => (await resident()).properties.map((p) => p.id).sort()
  assert.deepEqual(await visible(), [personal, joint].sort())
  await denied(() => membership(db, slug, 'resident', token))
  const companyPassword = generate()
  await accounts('issueOwner', { id: business, password: companyPassword })
  const companySession = await openSession(db, slug, 'resident', {
    username: (await member(business)).login,
    password: companyPassword,
  })
  const companyPortal = () => inspect(db, slug, 'resident', companySession)
  assert.deepEqual(
    (await companyPortal()).properties.map((p) => p.id),
    [commercial],
  )
  await invalid(() => accounts('death', { id: business }))
  const transfers = (await detail(business)).transfers
  await submit('edit', {
    ...company,
    id: business,
    representatives: [
      {
        name: passport.name,
        idType: passport.idType,
        identity: passport.identity,
        role: 'Secretary',
      },
    ],
  })
  const changed = await detail(business)
  await assert.rejects(companyPortal, (e) => e.status === 401)
  assert.equal((await member(business)).issued, false)
  assert.equal(changed.representatives.length, 1)
  assert.equal(changed.representatives[0].member, second)
  assert.deepEqual(changed.transfers, transfers)
  assert.equal((await holding(commercial)).holder, business)
  assert.deepEqual(await visible(), [personal, joint].sort())

  // Nominees are tracked per holding and cannot be assigned by an unrelated member.
  const nominee = { name: 'Test Nominee', relation: 'Sibling', idType: 'NICOP', identity: '9999900000078' }
  const nominate = (property, nominees) => submit('nominees', { id: first, property, nominees })
  await invalid(() => nominate(commercial, [nominee]))
  await nominate(personal, [nominee])
  await invalid(() => nominate(personal, [nominee, nominee]))
  assert.equal((await detail(first)).nominees.length, 1)
  await nominate(joint, [{ ...nominee, identity: '9999900000080', name: 'Other nominee' }])
  assert.equal((await detail(first)).nominees.length, 2)
  await nominate(joint, [])
  const remaining = (await detail(first)).nominees
  assert.equal(remaining.length, 1)
  assert.equal(remaining[0].property, personal)
  assert.equal(remaining[0].name, nominee.name)
  await invalid(() => submit('primary', { property: joint, id: business }))
  await submit('primary', { property: joint, id: second })
  assert.equal((await holding(joint)).holder, second)
  assert.deepEqual((await holding(joint)).shares, original.shares)
  assert.deepEqual(await visible(), [personal])
  for (const id of [first, second]) {
    const change = (await detail(id)).transfers.find(
      (row) => row.property === joint && row.resulting.holder === second,
    )
    assert.equal(change.original.holder, first)
    assert.deepEqual(change.resulting.shares, original.shares)
  }

  // Import links to the approved membership without creating a second account.
  const sheet = [
    columns((await register()).rules.levels),
    ['N-303', 'Plot', 'Residential', '10 marla', approved.login, '', '', 'C', '3', 'Plot 303'],
  ]
  assert.equal((await enter('preview', { rows: sheet })).rows[0].status, 'Ready')
  const verified = [columns((await register()).rules.levels, true), [...sheet[1], 'NICOP', digits]]
  assert.equal((await enter('preview', { rows: verified })).rows[0].status, 'Ready')
  const wrongId = [verified[0], [...sheet[1], 'Passport', passport.identity]]
  assert.equal((await enter('preview', { rows: wrongId })).rows[0].status, 'Error')
  await invalid(() => enter('import', { rows: wrongId, confirmed: [2] }))
  await enter('import', { rows: verified, confirmed: [2] })
  const imported = (await get()).properties.find((p) => p.reference === 'N-303')
  assert.equal(imported.holder, first)
  assert.deepEqual(await visible(), [personal, imported.id].sort())
  assert.equal((await get()).members.length, 3)
  assert.equal((await office()).members.filter((p) => p.id === first).length, 1)

  const other = (body = null, query = {}) => membership(db, 'foechs', 'office', root, query, body)
  const otherPost = async (op, fields) => other({ op, ...fields, version: (await other()).version })
  await invalid(() => other(null, { item: first }))
  await invalid(() => otherPost('primary', { id: first, property: joint }))
  assert.equal((await otherPost('check', { idType: 'CNIC', identity: digits })).match, null)
  const duplicateInOther = await otherPost('apply', individual)
  assert.notEqual(duplicateInOther.id, first)
  assert.equal((await check('CNIC', digits)).match.id, first)
  assert.equal(
    (await otherPost('check', { idType: 'CNIC', identity: digits })).match.id,
    duplicateInOther.id,
  )
  await invalid(() => submit('approve', { id: duplicateInOther.id }))

  await toggle('Disabled')
  await denied(() => get())
  assert((await other()).rights.create)
  await toggle('Enabled')
  await install(db)
  assert.equal((await get()).members.length, 3)
  assert.equal((await detail(first)).nominees.length, 1)
  assert.equal((await holding(joint)).holder, second)

  // Configured routing runs before the membership number is issued.
  await accounts('orgRule', {
    module: '07',
    name: 'Membership scrutiny',
    department: (await office()).org.defaultId,
    keyword: 'Membership application',
    steps: ['HOD', 'Society Super Admin'],
  })
  const staged = (await submit('apply', { ...passport, identity: 'DEMO0089' })).id
  const incoming = await member(staged)
  assert.equal(incoming.review.step, 'HOD')
  const suggested = (await get()).suggested
  const stage = await submit('approve', { id: staged })
  assert(stage.intermediate)
  assert.equal((await member(staged)).login, null)
  assert.equal((await member(staged)).review.step, 'Society Super Admin')
  assert.equal((await get()).suggested, suggested)
  await conflict(() => submit('edit', { ...passport, id: staged, identity: 'DEMO0089' }))
  await submit('approve', { id: staged })
  assert.equal((await member(staged)).login, suggested)
  // Permission checks operate on the server even for direct requests.
  const officeData = await inspect(db, 'foechs', 'office', root)
  const employee = officeData.employees.find((e) => e.login === 'EMP-002')
  const credentialsForWork = await command(db, 'foechs', 'office', root, {
    op: 'reset',
    id: employee.id,
    version: officeData.version,
  })
  const login = () =>
    openSession(db, 'foechs', 'staff', {
      username: credentialsForWork.login,
      password: credentialsForWork.secret,
    })
  const user = await login()
  await denied(() => membership(db, 'foechs', 'staff', user))
  await command(db, 'foechs', 'office', root, {
    op: 'privileges',
    id: employee.id,
    roles: employee.roles,
    overrides: { '07:View': true },
    version: (await inspect(db, 'foechs', 'office', root)).version,
  })
  const reader = await login()
  const restricted = (body = null) => membership(db, 'foechs', 'staff', reader, {}, body)
  const limited = await restricted()
  assert(!limited.rights.approve && !limited.rights.edit && !limited.rights.create)
  for (const op of ['approve', 'reject', 'edit', 'apply']) {
    await denied(() => restricted({ op, id: duplicateInOther.id, ...individual, version: limited.version }))
  }
})
