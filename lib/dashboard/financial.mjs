import { rows } from '../access/core.mjs'
import { balances, collections, compare, groups, sum, splitDues } from './metrics.mjs'
import { money, monthName, dayLabel, breakdowns, monthStart, previous } from './options.mjs'

export async function financial({ db, slug, view, add, has, props, name, org, apps, multi, from, to, q }) {
  if (!has('20') && !has('21') && !has('24') && !has('25')) return
  const properties = new Map(props.map((p) => [p.id, p]))
  const bills = await rows(
    db,
    `SELECT r.id,r.property,r.charge,r.title,r.issued_on::text AS issued,
 (r.due_at AT TIME ZONE 'Asia/Karachi')::date::text AS due,
 r.paid-COALESCE(v.paid,0)::int AS opening,
 (SELECT c.stage FROM collection_cases c WHERE c.society=r.society AND c.bill=r.id AND c.effective<=$2 ORDER BY effective DESC,id DESC LIMIT 1) AS stage
 FROM resident_records r LEFT JOIN (SELECT bill,sum(amount) AS paid FROM access_payments WHERE society=$1 AND status='Verified' GROUP BY bill) v ON r.id=v.bill
 WHERE r.society=$1 AND r.kind='Bill' ORDER BY r.issued_on DESC,r.id`,
    slug,
    to,
  )
  const ledger = await rows(
    db,
    `SELECT p.id,p.amount,p.channel,p.bill,p.status,p.reference,p.paid_on::text AS date FROM access_payments p WHERE p.society=$1 AND p.paid_on<=$2 AND p.status IN ('Verified','Pending') ORDER BY p.paid_on DESC,p.id`,
    slug,
    to,
  )
  const book = new Map()
  for (const bill of bills) {
    const p = properties.get(bill.property)
    if (p)
      book.set(bill.id, {
        ...bill,
        facts: p.facts,
        block: p.block,
        location: p.location,
        levels: view.levels,
        address: p.address,
        holderName: name(p.holder),
        category: bill.title.split(' · ')[0],
      })
    // Existing paid amounts without a dated, verified receipt reduce dues only.
  }
  const receipts = ledger.filter((p) => book.has(p.bill))
  // File receipts are confirmed by the office and contribute to cash collections.
  // Keep them out of property bill recovery and earned income until posted to accounting.
  if (has('08') && has('21')) {
    const booked = await db.prisma.booking_payments.findMany({
      where: { society: slug, paid_on: { lte: new Date(to) } },
      select: {
        amount: true,
        reference: true,
        paid_on: true,
        file_id: true,
        booking_files: {
          select: { reference: true, booking_allotments: { select: { property: true, allotted: true } } },
        },
      },
      orderBy: { paid_on: 'desc' },
    })
    for (const p of booked) {
      const allocation = p.booking_files.booking_allotments
      if (
        q.block &&
        (!allocation || allocation.allotted > new Date(to) || !properties.has(allocation.property))
      )
        continue
      receipts.push({
        file: p.file_id,
        label: p.booking_files.reference,
        reference: p.reference,
        date: p.paid_on.toISOString().slice(0, 10),
        amount: p.amount,
        status: 'Verified',
      })
    }
    receipts.sort((a, b) => b.date.localeCompare(a.date))
  }
  // Office staff record reconciled fee receipts and refunds with the case.
  // Keep them separate from bill recovery and avoid posting them twice.
  const feeModules = ['10', '11'].filter((code) => has(code) && has('21'))
  if (feeModules.length) {
    const fees = await db.prisma.service_cases.findMany({
      where: { society: slug, module: { in: feeModules } },
      select: { id: true, module: true, reference: true, property: true, data: true },
    })
    for (const item of fees) {
      if (q.block && !properties.has(item.property)) continue
      const transfer = item.module === '10'
      const rows = transfer ? item.data.fee?.entries : item.data.receipts
      for (const row of rows || []) {
        const date = row.paidOn || row.date
        if (!date || date > to) continue
        receipts.push({
          application: (transfer ? 'transfers/' : 'certificates/') + item.id,
          category: transfer ? 'Transfer fees' : 'Certificate fees',
          date,
          reference: row.reference,
          amount: row.amount,
          status: 'Verified',
          label: item.reference,
        })
      }
    }
    receipts.sort((a, b) => b.date.localeCompare(a.date))
  }
  const receipt = (p) =>
    p.application
      ? {
          title: p.reference,
          sub: [p.date, p.category, p.label, p.amount < 0 ? 'Refund' : null].filter(Boolean).join(' · '),
          value: money(p.amount),
          link: p.application,
        }
      : p.file
        ? {
            title: p.reference,
            sub: p.date + ' · Booking · ' + p.label,
            value: money(p.amount),
            link: 'bookings/' + p.file,
          }
        : {
            title: p.reference,
            sub: [p.date, book.get(p.bill)?.address, book.get(p.bill)?.category]
              .filter(Boolean)
              .join(' · '),
            value: money(p.amount),
            link: p.id ? 'requests/' + p.id : null,
          }
  const billRow = (b) => ({
    title: b.title,
    sub: [
      b.address,
      'Issued ' + b.issued,
      b.due ? 'Due ' + b.due : null,
      b.balance != null && has('23') ? b.stage : null,
    ]
      .filter(Boolean)
      .join(' · '),
    id: b.id,
    value: money(b.balance ?? b.charge),
    action: 'bill',
    stage: has('23') ? b.stage || 'Standard' : null,
    manage: has('23', 'Edit') && b.balance > 0,
    collect: has('21', 'Create') && b.balance > 0,
    balance: b.balance,
    issued: b.issued,
  })
  const c = collections(
    [...book.values()],
    receipts.filter((p) => !p.file && !p.application),
    from,
    to,
  )
  const collected = receipts.filter((p) => p.status === 'Verified' && p.date >= from)
  if (has('20')) {
    add('billing', 'billed', 'Amount billed', c.issued.map(billRow), c.billed, 'money')
    const due = c.unpaid.map(billRow)
    const count = groups(c.unpaid, (b) => b.property)
    add(
      'billing',
      'outstanding',
      'Outstanding dues',
      due,
      sum(c.unpaid, 'balance'),
      'money',
      groups(c.overdue, (b) => b.property).size + ' properties overdue',
    )
    add(
      'billing',
      'arrears',
      'Overdue & arrears',
      c.overdue.map(billRow),
      sum(c.overdue, 'balance'),
      'money',
    )
    add(
      'billing',
      'owing',
      'Properties with dues',
      [...count.values()].map((items) => ({
        title: items[0].address,
        sub: items.length + ' unpaid bills',
        value: money(sum(items, 'balance')),
        children: items.map(billRow),
      })),
    )
    if (has('23'))
      add(
        'billing',
        'recoveryCases',
        'Installment & recovery cases',
        c.unpaid.filter((b) => ['Recovery', 'Installment'].includes(b.stage)).map(billRow),
      )
    if (has('21')) {
      const sub = c.billed ? 'of ' + money(c.billed) + ' billed' : 'No bills issued'
      add(
        'billing',
        'currentRate',
        'Current billing recovery',
        c.current.map(receipt),
        c.recovery,
        'percent',
        sub,
      )
      add(
        'billing',
        'allRate',
        'Bill collections / billing',
        c.verified.map(receipt),
        c.relative,
        'percent',
        sub,
      )
    }
    view.breakdowns = breakdowns.filter((b) =>
      b === 'Owner'
        ? has('07') || has('02')
        : b === 'Recovery status'
          ? has('23')
          : ['Category & size', 'Occupancy'].includes(b)
            ? has('06')
            : true,
    )
    const mode = view.breakdowns.includes(q.group) ? q.group : view.breakdowns[0]
    const level = view.levels.includes(q.level)
      ? q.level
      : view.levels.includes('Block')
        ? 'Block'
        : view.levels[0]
    const split = splitDues(c.unpaid, mode, level)
    add(
      'billing',
      'duesGroups',
      'Outstanding by ' + (mode === 'Location' ? level : mode).toLowerCase(),
      split.map((x) => ({
        title: x.title,
        sub: x.items.length + ' bills',
        value: money(x.value),
        children: x.items.map(billRow),
      })),
      split.length,
      'count',
      money(sum(c.unpaid, 'balance')) + ' total',
    )
  }
  if (has('21')) {
    add('collections', 'verified', 'Verified collections', collected.map(receipt), sum(collected), 'money')
    add(
      'billing',
      'pending',
      'Awaiting verification',
      c.pending.map(receipt),
      sum(c.pending),
      'money',
      c.pending.length + ' payments',
    )
    const pair = compare(receipts, to)
    view.charts.collections = pair.map(({ start, points, total }, i) => {
      const label = monthName(start)
      add(
        'collections',
        'line' + i,
        label,
        pair[i].entries.map(receipt),
        total,
        'money',
        'Days 1–' + (points.length - 1),
      )
      return { label, points, total }
    })
    for (const [i, [label, items]] of [
      ...groups(collected, (r) =>
        r.file ? 'Booking installments' : r.category || book.get(r.bill).category,
      ),
    ].entries())
      add(
        'collections',
        'category' + i,
        label,
        items.map(receipt),
        sum(items),
        'money',
        'By charge category',
      )
  }
  const entries = await rows(
    db,
    'SELECT id,effective::text,description,kind,amount,account,department FROM financial_activity WHERE society=$1 AND effective<=$2 ORDER BY effective DESC,id',
    slug,
    to,
  )
  const rowsFor = (list) =>
    list.map((e) => ({
      title: e.description,
      sub: [
        e.effective,
        e.kind,
        e.account,
        multi ? org.teams.find((t) => t.id === e.department)?.name : null,
      ]
        .filter(Boolean)
        .join(' · '),
      value: money(e.signed ?? e.amount),
      link: e.bill && e.id && has('21') ? 'requests/' + e.id : null,
    }))
  // Accounting is society-wide, including settlements from all blocks.
  const all = has('21') ? ledger : []
  const a = balances(entries, all, from, to)
  if (has('25'))
    add(
      'finance',
      'budget',
      'Budget',
      rowsFor(a.budget),
      sum(a.budget),
      'money',
      has('24') ? money(sum(a.expenses)) + ' spent' : '',
    )
  if (!has('24')) return
  for (const [key, label] of [
    ['income', 'Total income'],
    ['expenses', 'Total expenses'],
    ['cash', 'Cash in hand'],
    ['bank', 'Bank balance'],
    ['vendors', 'Vendor liabilities'],
  ]) {
    add(
      'finance',
      key,
      label,
      rowsFor(a[key]),
      sum(a[key], ['cash', 'bank', 'vendors'].includes(key) ? 'signed' : 'amount'),
      'money',
      ['cash', 'bank', 'vendors'].includes(key) ? 'As of ' + to : '',
    )
  }
  add('finance', 'net', 'Surplus / deficit', rowsFor([...a.income, ...a.expenses]), a.surplus, 'money')
  add(
    'finance',
    'financialApprovals',
    'Pending financial approvals',
    apps.filter((w) => ['20', '21', '23', '24', '25'].includes(w.module)).map((w) => w.row),
  )
  if (multi)
    for (const [id, list] of groups(a.expenses, (e) => e.department)) {
      const team = org.teams.find((t) => t.id === id)
      add(
        'finance',
        'spend' + id,
        team?.name || 'Other spending',
        rowsFor(list),
        sum(list),
        'money',
        'Department expenditure',
      )
    }
  let end = to
  for (let i = 0; i < 6; i++) {
    const start = monthStart(end)
    const part = balances(entries, all, start, end)
    add(
      'activity',
      'month' + i,
      monthName(start),
      rowsFor([...part.income, ...part.expenses]),
      part.surplus,
      'money',
      '',
      { income: sum(part.income), expenses: sum(part.expenses), until: dayLabel(end) },
    )
    end = previous(start)
  }
}
