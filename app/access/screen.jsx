'use client'
import { Possession, Transfers, Certificates } from '../cases/register'
import { KeyRound as PossessionIcon, ArrowRightLeft, FileBadge } from 'lucide-react'
import { Bookings } from '../bookings/bookings'
import { Billing } from '../billing/billing'
import { Collections } from '../collections/collections'
import { Accounting } from '../accounting/accounting'
import {
  Complaints,
  Workorders,
  Assets,
  Sanitation,
  WaterSupply,
  SharedFacilities,
} from '../operations/operations'
import { HumanResources } from '../hr/hr'
import { Procurement, Projects, Fleet } from '../development/board'
import { Legal } from '../legal/legal'
import { CommunityHub } from '../community/hub'
import { Reports } from '../reports/reports'
import { InboxBell } from '../inbox/bell'
import { NavTree } from '../nav/tree'
import { GROUPED_IDS } from '../nav/groups'
import { Membership } from '../membership/membership'
import { Registry as PropertyRegistry } from '../registry/registry'
import { Land } from '../land/land'
import { Map as PlanIcon } from 'lucide-react'
import { Dashboard } from '../dashboard/dashboard'
import { LayoutDashboard } from 'lucide-react'
import { useRef, useEffect, useState } from 'react'
import {
  ArrowRight,
  Network,
  ArrowLeft,
  PanelLeft,
  UserRound,
  UsersRound,
  House,
  ShieldCheck,
  History,
  ClipboardList,
  Menu,
  X,
  LogOut,
  Check,
  FileText,
  Files,
  ContactRound,
  BriefcaseBusiness,
  Wallet,
  Receipt,
  MessageSquare,
  HardHat,
  Landmark,
  Box,
  Trash2,
  Droplets,
  TreePine,
  IdCard,
  ShoppingCart,
  FolderKanban,
  Truck,
  Scale,
  Megaphone,
  BarChart3,
} from 'lucide-react'
import { Mark, theme, Field, Password, Drawer, Tag } from '../kit'
import { labels, can, personnel } from '../../lib/access/policy.mjs'
import { Registry, PropertyList, Roles, Log, Requests, Home, Household, Activity, Profile } from './views'
import { Organization, OrgAlerts, WorkQueue } from './organization'
import { Actions } from './actions'

async function call(path, body) {
  const res = await fetch(path, {
    cache: 'no-store',
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    if (res.status === 401 && !path.endsWith('/login')) location.reload()
    throw Error(data?.error || 'Connection interrupted. Please try again.')
  }
  return data
}
export function SignIn({ surface, slug, profile }) {
  const [error, problem] = useState(''),
    [busy, setBusy] = useState(false),
    [forgot, toggle] = useState(false),
    [done, complete] = useState('')
  const [link, read] = useState([])
  useEffect(() => {
    if (surface === 'verify') read(location.hash.slice(1).split('/'))
  }, [surface])
  const verify = surface === 'verify',
    staff = surface === 'staff',
    resident = surface === 'resident'
  const title = staff
    ? 'Staff sign in'
    : forgot
      ? 'Recover owner access'
      : verify
        ? link[0] === 'reset'
          ? 'Reset password'
          : 'Confirm your email'
        : 'Resident sign in'
  async function submit(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    setBusy(true)
    problem('')
    try {
      const path = '/api/v1/access/' + slug + '/'
      if (forgot || verify) {
        const result = await call(path + 'resident/recovery', {
          op: forgot ? 'forgot' : 'verify',
          ...fields,
          token: link[1],
        })
        complete(
          forgot
            ? 'If the owner account has a verified email, a reset link will arrive there.'
            : result.verify
              ? 'Check the new address to finish verification.'
              : link[0] === 'reset'
                ? 'Password updated. Sign in again.'
                : 'Your email has been verified.',
        )
      } else {
        await call(path + surface + '/login', fields)
        if (staff && location.hash) location.reload()
        else location.replace('/' + slug + '/' + surface)
      }
    } catch (e) {
      problem(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="center" style={theme(profile)}>
      <title>{title + ' · ' + profile.name}</title>
      <section className="entry panel">
        <div className="mast">
          <div className="brand">
            <Mark profile={profile} />
            {profile.name}
          </div>
        </div>
        <form className="stack access-login" onSubmit={submit}>
          <h1>{title}</h1>
          {done ? (
            <>
              <p>{done}</p>
              <a className="btn dark" href={'/' + slug + '/resident'}>
                Resident sign in
              </a>
            </>
          ) : (
            <>
              {!verify && (
                <Field
                  label={
                    staff ? 'Employee ID' : forgot ? 'Membership number' : 'Membership number or login ID'
                  }
                  name={forgot ? 'login' : 'username'}
                  autoComplete="username"
                  autoCapitalize="none"
                />
              )}
              {!forgot && (!verify || link[0] === 'reset') && (
                <Password label={verify ? 'New password' : 'Password'} fresh={verify} />
              )}
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              <button className="btn dark" disabled={busy}>
                {busy ? 'Please wait…' : forgot ? 'Send reset link' : verify ? 'Confirm' : 'Sign in'}{' '}
                <ArrowRight size={17} />
              </button>
              {resident && (
                <button
                  type="button"
                  className="bare"
                  onClick={() => {
                    toggle(!forgot)
                    problem('')
                  }}
                >
                  {forgot ? 'Back to sign in' : 'Forgot your password?'}
                </button>
              )}
              {forgot && (
                <small>
                  Family members and renters can ask their owner or the society office for a replacement
                  password. Owners without verified email can visit the office.
                </small>
              )}
              <div className="portal-nav">
                <a href={'/' + slug}>Society office</a>
                <a href={'/' + slug + (staff ? '/resident' : '/staff')}>
                  {staff ? 'Resident' : 'Staff'} sign in
                </a>
              </div>
            </>
          )}
        </form>
      </section>
    </main>
  )
}
import { communityNav, available } from '../cases/register'
const panels = {
  ...communityNav,
  possession: ['Possession', PossessionIcon, Possession],
  transfers: ['Transfers & inheritance', ArrowRightLeft, Transfers],
  certificates: ['Certificates', FileBadge, Certificates],
  bookings: ['Booking & allotment', Files, Bookings],
  membership: ['Membership & ownership', ContactRound, Membership],
  registry: ['Property registry', House, PropertyRegistry],
  land: ['Land & master plan', PlanIcon, Land],
  dashboard: ['Work dashboard', LayoutDashboard, Dashboard],
  billing: ['Billing & charges', Wallet, Billing],
  collections: ['Payments & collections', Receipt, Collections],
  accounting: ['Accounting & budgets', Landmark, Accounting],
  complaints: ['Complaints', MessageSquare, Complaints],
  workorders: ['Work orders', HardHat, Workorders],
  assets: ['Infrastructure', Box, Assets],
  sanitation: ['Sanitation', Trash2, Sanitation],
  water: ['Water supply', Droplets, WaterSupply],
  facilities: ['Parks', TreePine, SharedFacilities],
  hr: ['HR & payroll', IdCard, HumanResources],
  procurement: ['Procurement', ShoppingCart, Procurement],
  projects: ['Projects', FolderKanban, Projects],
  fleet: ['Fleet', Truck, Fleet],
  legal: ['Legal archive', Scale, Legal],
  community: ['Community', Megaphone, CommunityHub],
  reports: ['Reports and data', BarChart3, Reports],
  hrprofile: ['My account', IdCard, HumanResources],
  owners: ['Owners', UsersRound, Registry],
  properties: ['Property access', House, PropertyList],
  households: ['Family & renters', ContactRound, Registry],
  employees: ['Employees', BriefcaseBusiness, Registry],
  roles: ['Roles & permissions', ShieldCheck, Roles],
  departments: ['Departments', Network, Organization],
  work: ['Work assignments', ClipboardList, WorkQueue],
  requests: ['Resident requests', ContactRound, Requests],
  audit: ['Account log', History, Log],
  home: ['My property', House, Home],
  family: ['Family accounts', UsersRound, Household],
  rentals: ['Renters', ContactRound, Household],
  activity: ['Household activity', FileText, Activity],
  profile: ['My account', UserRound, Profile],
}
export function Access({ initial, surface }) {
  const [data, set] = useState(initial),
    [page, setPage] = useState(''),
    [property, pick] = useState(''),
    [drawer, show] = useState(null)
  const [filter, setFilter] = useState('')
  const [queueId, setQueue] = useState('')
  const [busy, wait] = useState(false),
    [error, problem] = useState(''),
    [notice, toast] = useState(''),
    [small, collapse] = useState(false),
    [mobile, menu] = useState(false)
  const { actor, society, properties, manage, review, residents } = data
  const office = surface === 'office',
    resident = surface === 'resident',
    owner = actor.kind === 'owner',
    ownHr =
      !office &&
      personnel.includes(actor.kind) &&
      society.modules['32'] === 'Enabled' &&
      (actor.kind === 'employee' || !can(actor, '32:View'))
  const prop = properties.find((p) => p.id === property) || properties[0]
  const enabled = society.modules['02'] === 'Enabled'
  const extraPages = Object.keys(communityNav).filter(
    (k) =>
      available(society, k) &&
      (resident ? owner || k !== 'construction' : !office && can(actor, communityNav[k][3] + ':View')),
  )
  const pages = resident
    ? [
        'home',
        ...(owner && society.modules['09'] === 'Enabled' ? ['possession'] : []),
        ...(owner && society.modules['10'] === 'Enabled' ? ['transfers'] : []),
        ...(society.modules['11'] === 'Enabled' ? ['certificates'] : []),
        ...(owner ? ['family', 'rentals'].filter((_, i) => society.modules[13 + i] === 'Enabled') : []),
        ...extraPages,
        ...(society.modules['39'] === 'Enabled' ? ['community'] : []),
        'activity',
        'profile',
      ]
    : [
        ...(!office && society.modules['04'] === 'Enabled' && actor.overrides?.['04:View'] !== false
          ? ['dashboard']
          : []),
        ...(!office && society.modules['05'] === 'Enabled' && can(actor, '05:View') ? ['land'] : []),
        ...(!office && society.modules['06'] === 'Enabled' && can(actor, '06:View') ? ['registry'] : []),
        ...(!office && society.modules['07'] === 'Enabled' && can(actor, '07:View') ? ['membership'] : []),
        ...(!office && society.modules['08'] === 'Enabled' && can(actor, '08:View') ? ['bookings'] : []),
        ...(!office && society.modules['09'] === 'Enabled' && can(actor, '09:View') ? ['possession'] : []),
        ...(!office && society.modules['10'] === 'Enabled' && can(actor, '10:View') ? ['transfers'] : []),
        ...(!office && society.modules['11'] === 'Enabled' && can(actor, '11:View') ? ['certificates'] : []),
        ...(!office &&
        (society.modules['20'] === 'Enabled' || society.modules['22'] === 'Enabled') &&
        can(actor, '20:View')
          ? ['billing']
          : []),
        ...(!office && society.modules['21'] === 'Enabled' && can(actor, '21:View') ? ['collections'] : []),
        ...(!office &&
        (society.modules['24'] === 'Enabled' || society.modules['25'] === 'Enabled') &&
        (can(actor, '24:View') || can(actor, '25:View'))
          ? ['accounting']
          : []),
        ...(!office && society.modules['26'] === 'Enabled' && can(actor, '26:View') ? ['complaints'] : []),
        ...(!office && society.modules['27'] === 'Enabled' && can(actor, '27:View') ? ['workorders'] : []),
        ...(!office && society.modules['28'] === 'Enabled' && can(actor, '28:View') ? ['assets'] : []),
        ...(!office && society.modules['29'] === 'Enabled' && can(actor, '29:View') ? ['sanitation'] : []),
        ...(!office && society.modules['30'] === 'Enabled' && can(actor, '30:View') ? ['water'] : []),
        ...(!office && society.modules['31'] === 'Enabled' && can(actor, '31:View') ? ['facilities'] : []),
        ...(!office && society.modules['32'] === 'Enabled' && actor.kind !== 'employee' && can(actor, '32:View')
          ? ['hr']
          : []),
        ...(!office && society.modules['33'] === 'Enabled' && can(actor, '33:View') ? ['procurement'] : []),
        ...(!office && society.modules['34'] === 'Enabled' && can(actor, '34:View') ? ['projects'] : []),
        ...(!office && society.modules['35'] === 'Enabled' && can(actor, '35:View') ? ['fleet'] : []),
        ...(!office && society.modules['37'] === 'Enabled' && can(actor, '37:View') ? ['legal'] : []),
        ...(!office && society.modules['39'] === 'Enabled' && can(actor, '39:View') ? ['community'] : []),
        ...(!office && society.modules['40'] === 'Enabled' && can(actor, '40:View') ? ['reports'] : []),
        ...extraPages,
        ...(residents && enabled ? ['owners', 'properties', 'households'] : []),
        ...(manage ? ['employees'] : []),
        ...(office && enabled ? ['roles'] : []),
        ...(enabled || data.org ? ['work'] : []),
        ...(data.org?.browse ? ['departments'] : []),
        ...(enabled && (office || data.requests.length || data.payments.length) ? ['requests'] : []),
        ...(review && enabled ? ['audit'] : []),
        ...(ownHr ? ['hrprofile'] : []),
        ...(!office && !ownHr ? ['profile'] : []),
      ]
  const tab = pages.includes(page)
    ? page
    : page === 'profile' && pages.includes('hrprofile')
      ? 'hrprofile'
      : pages[0]
  const [title, , View] = panels[tab]
  const path = '/api/v1/access/' + society.slug + '/' + surface
  const latest = useRef(data)
  useEffect(() => {
    latest.current = data
  }, [data])
  useEffect(() => {
    const read = () => {
      const data = latest.current
      if (location.hash !== '#work') setQueue('')
      const [tab, ...parts] = location.hash.slice(1).split('/')
      const id = parts.join('/')
      setPage(tab)
      menu(false)
      show(null)
      setFilter(id || '')
      if (office && tab === 'owners' && id === 'numbering') {
        show({ op: 'numbers', title: 'Membership numbering', item: {} })
        history.replaceState(null, '', location.pathname + '#owners')
      } else if (
        id &&
        !resident &&
        ![
          'land',
          'registry',
          'membership',
          'bookings',
          'billing',
          'collections',
          'accounting',
          'complaints',
          'workorders',
          'assets',
          'sanitation',
          'water',
          'facilities',
          'hr',
          'hrprofile',
          'procurement',
          'projects',
          'fleet',
          'legal',
          'community',
          'reports',
          'possession',
          'transfers',
          'certificates',
          ...Object.keys(communityNav),
        ].includes(tab)
      ) {
        const source =
          tab === 'work'
            ? [...data.work, ...(data.closed || [])]
            : tab === 'requests'
              ? data.payments
              : tab === 'employees'
                ? data.employees
                : tab === 'properties'
                  ? data.properties
                  : data.members
        const item = source?.find((row) => String(row.id) === id)
        if (item) {
          const [op, title] =
            tab === 'work'
              ? [data.org ? 'orgCase' : 'task', 'Case #' + id]
              : tab === 'requests'
                ? ['reviewPayment', 'Payment details']
                : tab === 'properties'
                  ? ['holding', 'Property access']
                  : ['person', item.name]
          show({ op, title, item })
        }
        history.replaceState(null, '', location.pathname + '#' + tab)
      }
      problem('')
      window.scrollTo(0, 0)
    }
    const escape = (e) => {
      if (e.key === 'Escape') menu(false)
    }
    read()
    window.addEventListener('hashchange', read)
    window.addEventListener('keydown', escape)
    try {
      collapse(localStorage.getItem('nav-small') === 'true')
    } catch {}
    return () => {
      window.removeEventListener('hashchange', read)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => toast(''), 3200)
      return () => clearTimeout(t)
    }
  }, [notice])
  function go(p) {
    if (busy) return
    menu(false)
    show(null)
    location.hash = p
  }
  function open(op, title, item = {}) {
    if (!busy) {
      menu(false)
      problem('')
      show({ op, title, item })
    }
  }
  function close() {
    if (!busy) {
      problem('')
      show(null)
    }
  }
  async function save(op, args = {}) {
    if (busy) return
    wait(true)
    problem('')
    try {
      if (op === 'logout') {
        await call(path + '/logout', {})
        location.reload()
        return
      }
      const result = await call(path + '/action', { ...args, op, version: data.version })
      if (result.signedOut) {
        location.replace('/' + society.slug + '/' + surface)
        return
      }
      if (result.login)
        show({
          op: 'issued',
          title: result.secret ? 'Share credentials privately' : 'Login ID',
          item: result,
        })
      // Keep the current form visible while its register is refreshing.
      // Otherwise a second action on the stale row can appear to do nothing.
      try {
        set(await call(path))
      } catch {
        problem('Saved. Refresh this page to see the latest records.')
        return
      } finally {
        if (!result.login) show(null)
      }
      if (!result.login) toast(op === 'email' ? 'Verification email sent' : 'Changes saved')
    } catch (e) {
      problem(e.message)
    } finally {
      wait(false)
    }
  }
  const ctx = {
    refresh: async () => {
      try {
        set(await call(path))
      } catch {
        problem('Reload for the latest accounts.')
      }
    },
    data,
    actor,
    tab,
    queueId,
    queue: (id) => {
      setQueue(id)
      go('work')
    },
    pick,
    filter,
    property: prop,
    open,
    go,
    save,
    close,
    busy,
    problem,
    path,
    office,
    resident,
    owner,
    enabled,
    can: (permission) => can(actor, permission),
  }
  const role = office ? (actor.society ? 'Society Super Admin' : 'Platform Super Admin') : labels[actor.kind]
  const base = '/' + society.slug
  return (
    <div
      id="shell"
      className={'access-shell ' + (small ? 'mini ' : '') + (mobile ? 'menu' : '')}
      style={theme(society.profile)}
    >
      <title>{title + ' · ' + society.profile.name}</title>
      {mobile && <button id="shade" onClick={() => menu(false)} aria-label="Close menu" />}
      <aside id="side">
        <div className="navhead">
          <a className="brand" href={office ? base : '#' + pages[0]}>
            <Mark profile={society.profile} />
            <span>{society.profile.name}</span>
          </a>
          <button className="ico mobile" onClick={() => menu(false)} aria-label="Close navigation">
            <X />
          </button>
        </div>
        <nav className="navlist">
          {resident
            ? pages.map((id) => {
                const [label, Icon] = panels[id]
                return (
                  <button
                    key={id}
                    aria-label={label}
                    title={label}
                    className={'side-item ' + (id === tab ? 'current' : '')}
                    onClick={() => go(id)}
                  >
                    <Icon size={19} />
                    <span className="navlabel">{label}</span>
                  </button>
                )
              })
            : (
              <NavTree
                society={society}
                page={tab}
                go={go}
                allowed={new Set(pages)}
                counts={{
                  approvals: (data.work || []).filter((w) => !w.resolved_at).length,
                  complaints: (data.work || []).filter((w) => !w.resolved_at && String(w.module) === '26').length,
                }}
                extras={pages
                  .filter((id) => !GROUPED_IDS.has(id))
                  .map((id) => ({ id, label: panels[id][0] }))}
              />
            )}
        </nav>
        <button
          className="side-item sign-out"
          onClick={async () => {
            if (!office) return save('logout')
            try {
              const r = await fetch('/api/v1/session', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
              })
              if (r.ok) location.replace(actor.society ? base : '/')
              else problem('Sign out failed.')
            } catch {
              problem('Sign out failed.')
            }
          }}
          aria-label="Sign out"
        >
          <LogOut size={18} />
          <span className="navlabel">Sign out</span>
        </button>
        <button
          className="account"
          title={actor.login}
          onClick={() =>
            office
              ? location.assign(base + '#settings')
              : go(ownHr ? 'hrprofile' : 'profile')
          }
        >
          <span className="avatar">
            <UserRound size={19} />
          </span>
          <span className="navlabel">
            <b>{actor.name}</b>
            <small>{role}</small>
          </span>
        </button>
      </aside>
      <div className="body">
        <header id="top">
          <div className="bar">
            <button
              className="ico desktop"
              id="toggle"
              aria-label="Toggle sidebar"
              onClick={() => {
                collapse(!small)
                try {
                  localStorage.setItem('nav-small', String(!small))
                } catch {}
              }}
            >
              <PanelLeft size={21} />
            </button>
            <button className="ico mobile" onClick={() => menu(true)} aria-label="Open menu">
              <Menu size={21} />
            </button>
            <b className="access-caption">
              {tab === 'departments'
                ? 'Organization'
                : office
                  ? 'Accounts & access'
                  : resident
                    ? 'Resident portal'
                    : 'Staff portal'}
            </b>
            <div className="spacer" />
            {resident && prop ? (
              <select
                className="unit"
                aria-label="Select property"
                value={prop.id}
                onChange={(e) => pick(e.target.value)}
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address}
                  </option>
                ))}
              </select>
            ) : (
              <Tag>{actor.login}</Tag>
            )}
            <InboxBell ctx={ctx} />
          </div>
        </header>
        <main id="main">
          {error && !drawer && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {!enabled && (
            <div className="notice">
              Account management is off. The basic employee register remains available.
            </div>
          )}
          {data.org &&
            (tab !== 'dashboard' ||
              data.org.teams.some((d) => d.cover?.started && [d.head, d.cover.id].includes(actor.id))) && (
              <OrgAlerts ctx={ctx} />
            )}
          <View
            ctx={ctx}
            key={
              tab +
              property +
              ([
                'land',
                'registry',
                'membership',
                'bookings',
                'possession',
                'transfers',
                'certificates',
                ...Object.keys(communityNav),
                'legal',
                'community',
                'reports',
              ].includes(tab)
                ? filter
                : '')
            }
            title={title}
          />
        </main>
      </div>
      {drawer && (
        <Drawer key={drawer.op} title={drawer.title} close={close} problem={error} busy={busy}>
          <Actions {...drawer} ctx={ctx} />
        </Drawer>
      )}
      {notice && (
        <div className="toast row">
          <Check size={18} />
          {notice}
        </div>
      )}
    </div>
  )
}
