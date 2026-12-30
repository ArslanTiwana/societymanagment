'use client'
import { communityNav, Possession, Transfers, Certificates } from './cases/register'
import { KeyRound as PossessionIcon, ArrowRightLeft, FileBadge } from 'lucide-react'
import { Bookings } from './bookings/bookings'
import { Billing } from './billing/billing'
import { Collections } from './collections/collections'
import { Accounting } from './accounting/accounting'
import {
  Complaints,
  Workorders,
  Assets,
  Sanitation,
  WaterSupply,
  SharedFacilities,
} from './operations/operations'
import { HumanResources } from './hr/hr'
import { Procurement, Projects, Fleet } from './development/board'
import { Legal } from './legal/legal'
import { CommunityHub } from './community/hub'
import { Reports } from './reports/reports'
import { AccessDesk } from './access/desk'
import { NavTree } from './nav/tree'
import { pageEnabled, ACCESS_PAGES } from './nav/groups'
import { InboxBell } from './inbox/bell'
import { Membership } from './membership/membership'
import { ContactRound } from 'lucide-react'
import { Registry } from './registry/registry'
import { House as RegistryIcon } from 'lucide-react'
import { Land } from './land/land'
import { Map as PlanIcon } from 'lucide-react'
import { Dashboard } from './dashboard/dashboard'
import { ChartNoAxesCombined } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  UsersRound,
  Network,
  Plus,
  Search,
  Menu,
  LogOut,
  ChevronRight,
  PanelLeft,
  ChevronDown,
  UserRound,
  LayoutDashboard,
  Building2,
  Settings2,
  Layers,
  History,
  ClipboardList,
  ShieldCheck,
  BookOpen,
  Files,
  Check,
  X,
  Receipt,
  Landmark,
  Wallet,
  MessageSquare,
  HardHat,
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
import { theme, Mark, Field, Password, Drawer, Line, Toolbar, Empty } from './kit'
import { Overview, Directory, Modules, Queue, HistoryList, Administrators, Rules, Settings } from './sections'
import { Editor } from './editors'
import { modules, codes, ruleNames } from '../lib/catalog.mjs'

async function request(path, method = 'GET', payload) {
  const r = await fetch('/api/v1/' + path, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) {
    if (r.status === 401 && path !== 'session') window.location.reload()
    throw Error(data?.error || 'Connection interrupted. Refresh and try again.')
  }
  return data
}
export function Login({ name, profile }) {
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState('')
  async function login(e) {
    e.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      await request('session', 'POST', {
        ...Object.fromEntries(new FormData(e.currentTarget)),
        society: name,
      })
      const target = name ? '/' + name : '/'
      if (
        [
          '#land',
          '#registry',
          '#dashboard',
          '#membership',
          '#bookings',
          '#billing',
          '#collections',
          '#accounting',
          '#complaints',
          '#workorders',
          '#assets',
          '#sanitation',
          '#water',
          '#facilities',
          '#hr',
          '#procurement',
          '#projects',
          '#fleet',
          '#legal',
          '#community',
          '#reports',
          ...ACCESS_PAGES.map((x) => '#' + x),
          '#possession',
          '#transfers',
          '#certificates',
          ...Object.keys(communityNav).map((x) => '#' + x),
        ].includes(location.hash.split('/')[0])
      )
        location.reload()
      else location.replace(target)
    } catch (err) {
      setProblem(err.message)
      setBusy(false)
    }
  }
  return (
    <main className="center" style={theme(profile)}>
      <section className="entry panel">
        <div className="mast">
          <div className="brand">
            <Mark profile={profile} />
            {profile.name}
          </div>
          <svg viewBox="0 0 452 102" fill="none" aria-hidden="true">
            <circle cx="333" cy="49" r="35" fill="var(--peach)" />
            <path
              fill="var(--surface)"
              d="M0 72h55V48l29-18 26 18v22h45V37h31v35h32V54l41-28 41 28v15h46V48h35v26h71v28H0Z"
            />
            <g stroke="var(--accent)" strokeWidth="1.65" strokeLinejoin="round">
              <path d="M0 89h22V66h28v23h8V47l26-17 26 17v42h26V37h50v52h30V53l43-27 42 27v36h46V48h34v41h22V69h49M47 53l37-24 36 24m88 5 51-33 51 33M68 88V62h12v26m12-28h8v11h-8zM148 89V52h23v37m62 0V58h18v31m15-29h18v12h-18zM353 60h21m-21 10h21m-21 10h21M0 89h452" />
              <path d="M198 89V68m0 8c-11 0-11-22 0-27 11 5 11 27 0 27Zm124 13V71m0 9c-13 0-13-24 0-28 13 4 13 28 0 28Z" />
            </g>
          </svg>
        </div>
        <form className="stack" onSubmit={login}>
          <div>
            <h1>Sign in</h1>
            <p className="muted">{name ? 'Society administration' : 'Platform administration'}</p>
          </div>
          <Field
            label="Username"
            name="username"
            autoComplete="username"
            maxLength={48}
            autoCapitalize="none"
            spellCheck="false"
          />
          <Password />
          {problem && (
            <div role="alert" className="error">
              {problem}
            </div>
          )}
          <button className="btn dark" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={18} />
          </button>
          {name && (
            <nav className="portal-nav">
              <a href={'/' + name + '/resident'}>Resident sign in</a>
              <a href={'/' + name + '/staff'}>Staff sign in</a>
            </nav>
          )}
        </form>
      </section>
    </main>
  )
}
const nav = {
  ...communityNav,
  possession: ['Possession', PossessionIcon, Possession],
  transfers: ['Transfers & inheritance', ArrowRightLeft, Transfers],
  certificates: ['Certificates', FileBadge, Certificates],
  bookings: ['Booking & allotment', Files, Bookings],
  membership: ['Membership & ownership', ContactRound, Membership],
  registry: ['Property registry', RegistryIcon, Registry],
  land: ['Land & master plan', PlanIcon, Land],
  dashboard: ['Administration', ChartNoAxesCombined, Dashboard],
  billing: ['Billing & charges', Wallet, Billing],
  collections: ['Payments & collections', Receipt, Collections],
  accounting: ['Accounting & budgets', Landmark, Accounting],
  complaints: ['Complaints & requests', MessageSquare, Complaints],
  workorders: ['Work orders', HardHat, Workorders],
  assets: ['Infrastructure & assets', Box, Assets],
  sanitation: ['Sanitation & waste', Trash2, Sanitation],
  water: ['Water supply', Droplets, WaterSupply],
  facilities: ['Parks & shared spaces', TreePine, SharedFacilities],
  hr: ['HR & payroll', IdCard, HumanResources],
  procurement: ['Procurement & inventory', ShoppingCart, Procurement],
  projects: ['Projects & development', FolderKanban, Projects],
  fleet: ['Fleet & transport', Truck, Fleet],
  legal: ['Legal archive', Scale, Legal],
  community: ['Community services', Megaphone, CommunityHub],
  reports: ['Reports and data', BarChart3, Reports],
  owners: ['Owners', UsersRound, (p) => <AccessDesk {...p} tab="owners" />],
  properties: ['Property access', RegistryIcon, (p) => <AccessDesk {...p} tab="properties" />],
  households: ['Family & renters', ContactRound, (p) => <AccessDesk {...p} tab="households" />],
  employees: ['Employees', UsersRound, (p) => <AccessDesk {...p} tab="employees" />],
  roles: ['Roles & permissions', ShieldCheck, (p) => <AccessDesk {...p} tab="roles" />],
  departments: ['Departments', Network, (p) => <AccessDesk {...p} tab="departments" />],
  requests: ['Resident requests', ContactRound, (p) => <AccessDesk {...p} tab="requests" />],
  audit: ['Account log', History, (p) => <AccessDesk {...p} tab="audit" />],
  overview: ['Overview', LayoutDashboard, Overview],
  societies: ['Societies', Building2, Directory],
  work: ['Work register', ClipboardList, Queue],
  modules: ['Modules', Layers, Modules],
  rules: ['Operating rules', BookOpen, Rules],
  administrators: ['Administrators', ShieldCheck, Administrators],
  history: ['Change history', History, HistoryList],
  settings: ['Settings', Settings2, Settings],
}
function SearchPanel({ ctx }) {
  const [q, setQuery] = useState('')
  const { data, go, open, select, root } = ctx
  const results = [
    ...Object.entries(nav)
      .filter(([k]) => pageEnabled(data.society, k, { root }))
      .map(([k, [title]]) => [title, 'Page', () => go(k)]),
    ...data.directory.map((s) => [s.name + ' · ' + s.city, 'Society', () => select(s.slug)]),
    ...data.work.map((w) => [w.title, 'Case #' + w.id, () => open('case', w)]),
    ...Object.entries(ruleNames).map(([k, title]) => [title, 'Operating rules', () => go('rules', k)]),
    ...codes
      .filter((c) => root || data.society.modules[c] === 'Enabled')
      .map((c) => [modules[c], 'Module ' + c, () => go('modules', c)]),
  ].filter(([t, s]) => (t + ' ' + s).toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <Toolbar placeholder="Search this workspace" query={q} setQuery={setQuery} />
      {results.map(([title, sub, fn], i) => (
        <Line key={i} onClick={fn} title={title} sub={sub} />
      ))}
      {!results.length && <Empty>No matching records.</Empty>}
    </>
  )
}
export function Console({ initial }) {
  const [data, setData] = useState(initial),
    [route, setRoute] = useState('overview')
  const [collapsed, collapse] = useState(false),
    [drawer, setDrawer] = useState(null),
    [mobile, setMobile] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const { actor, society, platform, work } = data,
    root = !actor.society
  const [key, ...parts] = route.split('/')
  const filter = parts.join('/')
  const page = Object.hasOwn(nav, key) && pageEnabled(society, key, { root }) ? key : 'overview'
  const [heading, , Body] = nav[page]
  const pending = work.filter((w) => !w.resolved_at)
  useEffect(() => {
    const read = () => {
      setRoute(
        location.hash.slice(1) || (!root && society.modules['04'] === 'Enabled' ? 'dashboard' : 'overview'),
      )
      setDrawer(null)
      setError('')
      setMobile(false)
      window.scrollTo(0, 0)
    }
    const shortcut = (e) => {
      if (e.key === 'Escape') setMobile(false)
      if (
        e.key === '/' &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) &&
        !document.querySelector('dialog')
      ) {
        e.preventDefault()
        setDrawer({ kind: 'search' })
      }
    }
    read()
    try {
      collapse(localStorage.getItem('nav-small') === 'true')
    } catch {}
    window.addEventListener('hashchange', read)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', read)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => setNotice(''), 3500)
      return () => clearTimeout(id)
    }
  }, [notice])
  function open(kind, value) {
    setError('')
    setMobile(false)
    setDrawer({ kind, value })
  }
  function close() {
    if (!busy) {
      setDrawer(null)
      setError('')
    }
  }
  function go(name, sub = '') {
    close()
    setMobile(false)
    location.hash = name + (sub ? '/' + sub : '')
  }
  function select(name) {
    location.assign('/' + name + '#overview')
  }
  async function save(action, input = {}, message = 'Changes saved') {
    if (busy) return
    setBusy(true)
    setError('')
    const global = ['password', 'session', 'platform', 'societies'].includes(action)
    const path = global ? action : 'societies/' + society.slug + '/' + action
    const method =
      action === 'session' ? 'DELETE' : ['societies', 'work', 'password'].includes(action) ? 'POST' : 'PATCH'
    try {
      const result = await request(path, method, global ? input : { ...input, revision: society.revision })
      if (action === 'session' || result.signedOut) {
        location.replace(actor.society ? '/' + actor.society : '/')
        return
      }
      if (action === 'societies') {
        select(result.slug)
        return
      }
      const next = await request('workspace?society=' + society.slug)
      setData(next)
      setDrawer(null)
      setNotice(message)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  async function refresh() {
    try {
      setData(await request('workspace?society=' + society.slug))
    } catch {
      setError('Reload the workspace to see the latest cases.')
    }
  }
  const ctx = { data, root, go, open, close, save, busy, pending, select, filter, refresh, page }
  const complaintsOpen = pending.filter((w) => String(w.module) === '26').length
  const quick =
    page === 'societies' || (root && page === 'overview') ? ['create', 'New society'] : ['work', 'New case']
  return (
    <div
      id="shell"
      className={(collapsed ? 'mini ' : '') + (mobile ? 'menu' : '')}
      style={theme(society.profile)}
    >
      <title>{heading + ' · ' + platform.name}</title>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      {mobile && <button id="shade" aria-label="Close navigation" onClick={() => setMobile(false)} />}
      <aside id="side">
        <div className="navhead">
          <button className="brand" onClick={() => go('overview')} title={platform.name}>
            <Building2 size={28} />
            <span>{platform.name}</span>
          </button>
          <button className="mobile ico" aria-label="Close menu" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <nav className="navlist">
          <NavTree
            society={society}
            page={page}
            go={go}
            root={root}
            counts={{ approvals: pending.length, complaints: complaintsOpen }}
          />
        </nav>
        <div className="navfoot">
        <button
          className="side-item sign-out"
          title="Sign out"
          aria-label="Sign out"
          onClick={() => save('session')}
          disabled={busy}
        >
          <LogOut size={18} />
          <span className="navlabel">Sign out</span>
        </button>
        </div>
        <button className="account" aria-label="My account" onClick={() => open('password')}>
          <span className="avatar">
            <UserRound size={20} />
          </span>
          <span className="navlabel">
            <b>{actor.username}</b>
            <small>{root ? 'Platform' : 'Society'} Super Admin</small>
          </span>
          <ChevronDown size={16} className="account-chevron" />
        </button>
      </aside>
      <div className="body">
        <header id="top">
          <div className="bar">
            <button
              className="ico desktop"
              id="toggle"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => {
                collapse(!collapsed)
                try {
                  localStorage.setItem('nav-small', String(!collapsed))
                } catch {}
              }}
            >
              <PanelLeft size={20} />
            </button>
            <button className="ico mobile" aria-label="Open navigation" onClick={() => setMobile(true)}>
              <Menu size={21} />
            </button>
            <div className="breadcrumb">
              <button className="row" onClick={() => (root ? open('switch') : go('overview'))}>
                {society.profile.logo && <Mark profile={society.profile} />}
                <b>{society.profile.name}</b>
                {root && <ChevronDown size={15} />}
              </button>
              <ChevronRight size={15} />
              <span>{heading}</span>
            </div>
            <div className="spacer" />
            <button className="search-trigger" aria-label="Search" onClick={() => open('search')}>
              <Search size={18} />
              <span>Search workspace</span>
              <kbd>/</kbd>
            </button>
            <div className="vline" />
            <InboxBell ctx={ctx} />
            <button className="btn" onClick={() => open(quick[0])}>
              <Plus size={17} />
              {quick[1]}
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {error && !drawer && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <Body key={route} ctx={ctx} />
        </main>
      </div>
      {drawer && (
        <Drawer
          key={drawer.kind}
          title={
            {
              search: 'Search',
              switch: 'Select a society',
              create: 'New society',
              profile: 'Office and branding',
              modules: 'Module availability',
              case: 'Case details',
              work: 'New case',
              replace: 'Replace administrator',
              reset: 'Reset administrator password',
              password: 'Change my password',
              platform: 'Platform name',
              history: 'Change details',
              feature: 'Feature settings',
              rule: ruleNames[drawer.value],
            }[drawer.kind]
          }
          close={close}
          problem={error}
          busy={busy}
        >
          {drawer.kind === 'search' ? (
            <div className="drawer-pad stack">
              <SearchPanel ctx={ctx} />
            </div>
          ) : drawer.kind === 'switch' ? (
            <div className="drawer-pad stack">
              {data.directory.map((s) => (
                <Line key={s.slug} title={s.name} sub={s.city + ' · /' + s.slug} onClick={() => select(s.slug)}>
                  {s.slug === society.slug && <Check size={18} />}
                </Line>
              ))}
            </div>
          ) : (
            <Editor ctx={ctx} {...drawer} />
          )}
        </Drawer>
      )}
      {notice && (
        <div className="toast row" role="status">
          <Check size={18} />
          {notice}
        </div>
      )}
    </div>
  )
}
