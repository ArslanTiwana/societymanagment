import { check } from '../validation.mjs'
import { key } from '../access/core.mjs'
import { balanceFor } from '../bookings/terms.mjs'
import { today } from '../org/model.mjs'

// Keep booked installments distinct from property charges. Future installments
// survive an NDC and follow the file through an approved transfer.
export async function clearance(ctx, property, file = null) {
  const db = ctx.db.prisma,
    society = ctx.slug,
    day = ctx.day || today()
  let balance = 0,
    arrears = 0,
    fileDue = 0,
    fileBalance = 0
  if (property) {
    const bills = await db.resident_records.findMany({
      where: { society, property: key(property), kind: 'Bill' },
      select: { charge: true, paid: true, due_at: true },
    })
    const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' })
    for (const b of bills) {
      const amount = Math.max(0, b.charge - b.paid)
      balance += amount
      if (b.due_at && localDate.format(b.due_at) < day) arrears += amount
    }
    file = (
      await db.booking_allotments.findUnique({
        where: { society_property: { society, property } },
        select: { file_id: true },
      })
    )?.file_id
  }
  if (file) {
    const record = await db.booking_files.findFirst({
      where: { society, id: key(file) },
      select: {
        plan: true,
        schedule: true,
        booking_payments: { select: { paid_on: true, amount: true, installment: true } },
      },
    })
    check(record, 'The linked file is no longer available.', 409)
    const entries = record.booking_payments.map((p) => ({
      paidOn: p.paid_on.toISOString().slice(0, 10),
      amount: p.amount,
      index: p.installment,
    }))
    const amounts = balanceFor(record.plan, record.schedule, entries, day)
    fileDue = amounts.due
    fileBalance = amounts.balance
  }
  return { balance, arrears, fileDue, fileBalance }
}
export async function noDues(ctx, property, file) {
  const { balance, fileDue } = await clearance(ctx, property, file)
  check(!(balance || fileDue), 'Clear outstanding property charges and due installments first.', 409)
}

export async function assertNdc(ctx, transferCase, id) {
  const certificate = await ctx.db.prisma.service_cases.findFirst({
    where: {
      id: key(id),
      society: ctx.slug,
      module: '11',
      status: 'Issued',
      revoked_at: null,
      issued: { lte: new Date(ctx.day || today()) },
      expires: { gte: new Date(ctx.day || today()) },
    },
  })
  check(
    certificate &&
      certificate.data.type === 'NDC' &&
      certificate.data.transfer === transferCase.id &&
      certificate.applicant === transferCase.applicant &&
      certificate.file_id === transferCase.file_id &&
      certificate.property === transferCase.property,
    'Choose a valid No Dues Certificate issued for this transfer.',
    409,
  )
  await noDues(ctx, transferCase.property, transferCase.file_id)
  return certificate
}
