'use client'
import { GroupedNav } from './grouped-nav'
import { Access } from './access/screen'
import './access/access.css'
import { communityNav, available, Possession, Transfers, Certificates } from './cases/register'
import { KeyRound as PossessionIcon, ArrowRightLeft, FileBadge } from 'lucide-react'
import { Bookings } from './bookings/bookings'
import { Membership } from './membership/membership'
import { ContactRound } from 'lucide-react'
import { Registry } from './registry/registry'
import { House as RegistryIcon } from 'lucide-react'
import { Land } from './land/land'
import { Map as PlanIcon } from 'lucide-react'
import { Dashboard } from './dashboard/dashboard'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  UsersRound,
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
  ClipboardCheck,
  MessageSquareText,
  ShieldCheck,
  BookOpen,
  Files,
  Check,
  X,
} from 'lucide-react'
import { theme, Mark, Field, Password, Drawer, Line, Toolbar, Empty, Tag } from './kit'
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
  dashboard: ['Overview', LayoutDashboard, Dashboard],
  approvals: ['Approvals', ClipboardCheck, ({ ctx }) => <Queue ctx={{ ...ctx, filter: 'approvals' }} />],
  complaints: ['Complaints', MessageSquareText, ({ ctx }) => <Queue ctx={{ ...ctx, filter: 'complaints' }} />],
  overview: ['Overview', LayoutDashboard, Overview],
  societies: ['Societies', Building2, Directory],
  work: ['Work register', ClipboardList, Queue],
  modules: ['All modules', Layers, Modules],
  rules: ['Operating rules', BookOpen, Rules],
  administrators: ['Administrators', ShieldCheck, Administrators],
  history: ['Change history', History, HistoryList],
  settings: ['Settings', Settings2, Settings],
  accounts: ['Accounts & access', UsersRound, OfficeAccounts],
}
const accountTabs = {
  'accounts-owners': 'Owners',
  'accounts-properties': 'Property access',
  'accounts-households': 'Family & renters',
  'accounts-employees': 'Employees',
  'accounts-roles': 'Roles & permissions',
  'accounts-departments': 'Departments',
  'accounts-work': 'Work assignments',
  'accounts-requests': 'Resident requests',
  'accounts-audit': 'Account log',
}
function OfficeAccounts({ ctx }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    request('access/' + ctx.data.society.slug + '/office')
      .then((result) => { if (live) setData(result) })
      .catch((err) => { if (live) setError(err.message) })
    return () => { live = false }
  }, [ctx.data.society.slug])
  if (error) return <div className="error" role="alert">{error}</div>
  if (!data) return <p className="muted">Loading accounts & access…</p>
  return <Access initial={data} surface="office" embedded />
}
function SearchPanel({ ctx }) {
  const [q, setQuery] = useState('')
  const { data, go, open, select, root } = ctx
  const results = [
    ...Object.entries(nav)
      .filter(
        ([k]) =>
          available(data.society, k) &&
          (root || k !== 'societies') &&
          (k !== 'possession' || data.society.modules['09'] === 'Enabled') &&
          (k !== 'transfers' || data.society.modules['10'] === 'Enabled') &&
          (k !== 'certificates' || data.society.modules['11'] === 'Enabled') &&
          (k !== 'bookings' || data.society.modules['08'] === 'Enabled') &&
          (k !== 'membership' || data.society.modules['07'] === 'Enabled') &&
          (k !== 'registry' || data.society.modules['06'] === 'Enabled') &&
          (k !== 'land' || data.society.modules['05'] === 'Enabled') &&
          (k !== 'dashboard' || data.society.modules['04'] === 'Enabled'),
      )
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
  const activeNav = key === 'accounts' ? 'accounts-' + (parts[0] || 'owners') : key
  const page =
    Object.hasOwn(nav, key) &&
    available(society, key) &&
    (root || key !== 'societies') &&
    (key !== 'possession' || society.modules['09'] === 'Enabled') &&
    (key !== 'transfers' || society.modules['10'] === 'Enabled') &&
    (key !== 'certificates' || society.modules['11'] === 'Enabled') &&
    (key !== 'bookings' || society.modules['08'] === 'Enabled') &&
    (key !== 'membership' || society.modules['07'] === 'Enabled') &&
    (key !== 'registry' || society.modules['06'] === 'Enabled') &&
    (key !== 'land' || society.modules['05'] === 'Enabled') &&
    (key !== 'dashboard' || society.modules['04'] === 'Enabled')
      ? key
      : 'overview'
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
  const ctx = { data, root, go, open, close, save, busy, pending, select, filter, refresh }
  const item = (id) => {
    const [label, Icon] = nav[id]
    return (
      <button
        key={id}
        title={label}
        aria-label={label}
        aria-current={page === id ? 'page' : undefined}
        className={'side-item ' + (page === id ? 'current' : '')}
        onClick={() => go(id)}
      >
        <Icon size={19} />
        <span className="navlabel">
          {id === 'membership' ? 'Membership' : id === 'transfers' ? 'Transfers' : label}
        </span>
        {id === 'work' && pending.length > 0 && <Tag>{pending.length}</Tag>}
        {id === 'approvals' && <Tag>{pending.filter((w) => ['07', '08', '09', '10', '11', '12'].includes(w.module)).length}</Tag>}
        {id === 'complaints' && <Tag>{pending.filter((w) => w.module === '26').length}</Tag>}
      </button>
    )
  }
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
          {root && item('overview')}
          {society.modules['04'] === 'Enabled' ? item('dashboard') : !root && item('overview')}
          {item('approvals')}
          {item('complaints')}
          <div className="divider" />
          <div className="navlabel-heading">Society</div>
          <GroupedNav
            available={[
              ...Object.keys(communityNav).filter((k) => available(society, k)),
              ...[['05','land'],['06','registry'],['07','membership'],['08','bookings'],['09','possession'],['10','transfers'],['11','certificates']]
                .filter(([code]) => society.modules[code] === 'Enabled').map(([,id]) => id),
              'work', 'modules', 'rules', 'administrators', 'history', 'accounts-employees',
              ...(society.modules['02'] === 'Enabled' ? ['accounts-owners', 'accounts-properties', 'accounts-households', 'accounts-roles', 'accounts-requests', 'accounts-audit', 'accounts-work'] : []),
              ...(society.modules['03'] === 'Enabled' ? ['accounts-departments', 'accounts-work'] : []),
              ...(root ? ['societies'] : []),
            ]}
            active={activeNav}
            render={(id) => accountTabs[id] ? <button key={id} className={'side-item ' + (activeNav === id ? 'current' : '')} aria-current={activeNav === id ? 'page' : undefined} onClick={() => go('accounts/' + id.slice(9))}>
              <span className="navlabel">{accountTabs[id]}</span>
            </button> : item(id)}
            collapsed={collapsed}
            expand={() => collapse(false)}
            showEmpty
            onEmpty={() => go('modules')}
          />
        </nav>
        <div className="navfoot">
          {item('settings')}
          <button
            className="side-item"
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
          <Body key={page === 'accounts' ? 'accounts' : route} ctx={ctx} />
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
            <SearchPanel ctx={ctx} />
          ) : drawer.kind === 'switch' ? (
            data.directory.map((s) => (
              <Line key={s.slug} title={s.name} sub={s.city + ' · /' + s.slug} onClick={() => select(s.slug)}>
                {s.slug === society.slug && <Check size={18} />}
              </Line>
            ))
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
