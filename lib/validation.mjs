import { days, brandColors } from './catalog.mjs'

export class Invalid extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}
export function check(ok, message = 'Invalid request.', status = 422) {
  if (!ok) throw new Invalid(message, status)
}
export function line(value, label = 'Value', max = 100) {
  check(
    typeof value === 'string' &&
      value.trim() &&
      value.trim().length <= max &&
      !/[\p{Cc}\p{Cf}]/u.test(value),
    `${label} must be 1–${max} characters on a single line.`,
  )
  return value.trim()
}
export function slug(value) {
  check(
    typeof value === 'string' &&
      /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(value) &&
      !['api', 'platform', 'admin', 'login', 'settings', 'www', 'assets'].includes(value),
    'Use an available path of 3–40 lowercase letters, digits or internal hyphens.',
  )
  return value
}
export function handle(value) {
  check(
    typeof value === 'string' && /^[a-zA-Z0-9._-]{3,48}$/.test(value),
    'Usernames must be 3–48 letters, digits, dots, underscores or hyphens.',
  )
  return value
}
export function password(value) {
  check(
    typeof value === 'string' && value.trim().length >= 12 && value.length <= 256,
    'Use a password of 12–256 characters.',
  )
  return value
}
function color(hex) {
  check(typeof hex === 'string' && /^#[\da-f]{6}$/i.test(hex), 'Choose a valid theme color.')
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  check(
    0.2126 * r + 0.7152 * g + 0.0722 * b <= 0.178,
    'Choose darker colors so white labels remain readable.',
  )
  return hex
}
export function profile(value) {
  check(value && typeof value === 'object')
  const {
    name,
    city,
    address,
    phone = '',
    logo = '',
    accent = brandColors.accent,
    primary = brandColors.primary,
  } = value
  check(
    typeof logo === 'string' &&
      (!logo ||
        (logo.length <= 180000 && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(logo))),
    'Upload a smaller logo in PNG or JPEG format.',
  )
  return {
    name: line(name, 'Society name', 80),
    city: line(city, 'City', 60),
    address: line(address, 'Central office', 180),
    phone: phone ? line(phone, 'Phone', 35) : '',
    logo,
    accent: color(accent),
    primary: color(primary),
  }
}
function list(items, min = 1, max = 50) {
  check(
    Array.isArray(items) && items.length >= min && items.length <= max,
    `Provide ${min}–${max} entries.`,
  )
  return items
}
function unique(values) {
  check(new Set(values.map((s) => s.toLowerCase())).size === values.length, 'Remove duplicate entries.')
  return values
}
function strings(items, min = 1, max = 50) {
  return unique(list(items, min, max).map((i) => line(i, 'Entry', 160)))
}
function integer(n, min = 0, max = 99999999999) {
  check(Number.isSafeInteger(n) && n >= min && n <= max, `Enter a whole number between ${min} and ${max}.`)
  return n
}
export function validateRule(key, v) {
  check(v && typeof v === 'object')
  switch (key) {
    case 'calendar': {
      const validTime = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
      check(
        validTime(v.open) && validTime(v.close) && v.open < v.close,
        'Closing time must follow opening time.',
      )
      const working = strings(v.days, 1, 7)
      check(
        working.every((d) => days.includes(d)),
        'Select valid working days.',
      )
      const holidays = strings(v.holidays, 0, 365)
      check(
        holidays.every(
          (d) =>
            /^\d{4}-\d{2}-\d{2}$/.test(d) &&
            Number.isFinite(Date.parse(d)) &&
            new Date(d).toISOString().slice(0, 10) === d,
        ),
        'Enter valid holiday dates in YYYY-MM-DD format.',
      )
      return { open: v.open, close: v.close, days: working, holidays: holidays.sort() }
    }
    case 'charges': {
      const rows = list(v).map((item) => {
        check(item && ['Fee', 'Charge', 'Fine'].includes(item.kind), 'Select a fee, charge or fine.')
        return {
          name: line(item.name, 'Charge'),
          kind: item.kind,
          amount: integer(item.amount),
          days: integer(item.days, 0, 3650),
        }
      })
      unique(rows.map((r) => r.name))
      return rows
    }
    case 'applications':
      return { requirements: strings(v.requirements, 0), documents: strings(v.documents, 0) }
    case 'approvals': {
      const rows = list(v, 1, 20).map((i) => ({ role: line(i?.role, 'Approver'), limit: integer(i.limit) }))
      unique(rows.map((r) => r.role))
      return rows
    }
    case 'complaints':
      return {
        hours: integer(v.hours, 1, 8760),
        escalate: integer(v.escalate, 0, 8760),
        officer: line(v.officer, 'Escalate to'),
      }
    case 'properties':
      return {
        levels: strings(v.levels, 1, 10),
        categories: strings(v.categories),
        sizes: strings(v.sizes),
        classes: strings(v.classes),
      }
    default:
      throw new Invalid('Unknown rule group.')
  }
}
