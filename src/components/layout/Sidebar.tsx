import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useMatch, useNavigate } from 'react-router'
import { useClients } from '../../hooks/useClients'
import { clientPath, HUB_SECTIONS, OVERVIEW_GROUPS, OVERVIEW_TOP, STRATEGY_GROUPS, STRATEGY_TOP, strategyPath, type ClientGroup, type ClientSection } from '../../lib/clientSetup'
import { stepDay, stepLabel, strategyCurrent } from '../../lib/guide'
import type { ClientSummary } from '../../types/seo'
import Logo from '../ui/Logo'
import NavIcon, { type NavIconName } from '../ui/NavIcon'
import ThemeToggle from '../ui/ThemeToggle'

// Strategy groups / items hidden from the sidebar for now (pages + routes still work). GBP check + GBP care groups and
// the Strategy home + Sitemap + hotspots items (Site plan stays): Angel, Dec 4. Page briefs + Links groups too: Angel, Dec 5.
// GBP check (day4) back in the sidebar as "Maps › GBP check" (Angel, Dec 16).
const SIDEBAR_HIDDEN = new Set(['day6', 'day7', 'day89'])
const SIDEBAR_HIDDEN_ITEMS = new Set(['strategy', 'guide', 'pages'])
// Hub items hidden from the sidebar for now (route still works). Reports: Angel, Dec 16.
const HUB_HIDDEN = new Set(['reports-hub'])
// Strategy Builder sidebar (Angel, Dec 8: fewer one-item headings): Day 1's Client setup sits under "Start" with
// Uploads (setup first: Dec 16, work order).
const START_GROUP = 'day1'
// Shown as "Under dev" and not clickable on the live site; clickable on localhost (Angel, Dec 4). Empty for now:
// Vibe SEO left Dec 4 (chat page done); Page briefs + Links left Dec 5 (hidden instead).
const UNDER_DEV = 'Under dev'
const SIDEBAR_UNDER_DEV = new Set<string>()

// Left navigation (design: docs/design/Sidebar.png, Client.png). Same colors, Switch app and phone Menu as HQ.
// Modes:
//   - Hub (no client open): Overview · Clients · Settings (Templates + Add client removed, Angel Dec 4), then Recent clients
//     (last 5 opened, this browser, colored squares; Angel Dec 5). The full client list is NEVER
//     here (50+ clients): they live on Clients and in the client switcher.
//   - Client Overview (/clients/{site id}, /baseline, /results, /site, /notes…): the switcher (no back link),
//     the Overview items, and the Strategy Builder button.
//   - Strategy Builder (/clients/{site id}/strategy/…): ← Client overview, the switcher, Strategy home, guide,
//     uploads, then one group per Sam day (always open, no fold arrows: Angel, Dec 4).
// Collapse-to-icons (desktop) is kept (Angel, Nov 25). Every row shows its icon left of the label too (Angel, Dec 4).

// HQ's Apps page (the one-login portal). On localhost: HQ's dev server (cookies ignore ports, so you
// stay signed in). Override with VITE_HQ_URL (public address, not a secret).
const HQ_URL = import.meta.env.VITE_HQ_URL || (import.meta.env.DEV ? 'http://localhost:5173' : 'https://visual-vibe-dashboard.vercel.app')
const HQ_APPS_URL = `${HQ_URL.endsWith('/') ? HQ_URL.slice(0, -1) : HQ_URL}/apps`

const COLLAPSE_KEY = 'vv-seo-sidebar-collapsed'
const PHONE = '(max-width: 900px)'
const RECENT_KEY = 'vv-seo-recent-clients'
const RECENT_SHOWN = 5

const readRecent = () => readStored<string[]>(RECENT_KEY, [], (r) => (JSON.parse(r) as unknown[]).filter((x): x is string => typeof x === 'string'))

/** The hub's Clients list: the last 5 opened (still active or paused); topped up from the client list when fewer. */
function recentClients(recent: string[], clients: ClientSummary[]): ClientSummary[] {
  const byId = new Map(clients.map((c) => [c.siteId, c]))
  const picked = recent.map((id) => byId.get(id)).filter((c): c is ClientSummary => !!c)
  for (const c of clients) {
    if (picked.length >= RECENT_SHOWN) break
    if (!picked.includes(c)) picked.push(c)
  }
  return picked.slice(0, RECENT_SHOWN)
}

/** Square color per client, picked from the site id (same client = same color everywhere). */
const SWATCHES = ['#7C5CE6', '#8FA8E8', '#F2895B', '#C9B8F2', '#AFAFAF', '#4FB3A9', '#BAD657', '#E58BB5']
function swatch(siteId: string) {
  let h = 0
  for (const ch of siteId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return SWATCHES[h % SWATCHES.length]
}

/** Icon per sidebar row (shown left of the label, and alone in the collapsed rail). No two rows in one list share an icon. */
const ICON: Record<string, NavIconName> = {
  'hub-overview': 'overview',
  clients: 'projects',
  templates: 'sops',
  connections: 'plug',
  'reports-hub': 'reports',
  automation: 'automations',
  settings: 'settings',
  overview: 'overview',
  'vibe-seo': 'ideas',
  baseline: 'reports',
  results: 'trend',
  'site-check': 'seo',
  strategy: 'plan',
  setup: 'settings',
  guide: 'plan',
  uploads: 'upload',
  matrix: 'seo',
  database: 'builds',
  clusters: 'ideas',
  import: 'import',
  reports: 'reports',
  review: 'review',
  pages: 'sops',
  plan: 'projects',
  briefs: 'notes',
  gbp: 'vibe',
  'gbp-care': 'calendar',
  links: 'team',
  site: 'plug',
  notes: 'notes',
  conversions: 'target',
  'needs-you': 'review',
  'client-settings': 'settings',
}

function readStored<T>(key: string, fallback: T, parse: (raw: string) => T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : parse(raw)
  } catch {
    return fallback
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* per-browser convenience only */
  }
}

export default function Sidebar() {
  const everyone = useClients().data ?? []
  // The switcher lists active + paused clients; an archived client still shows its own name when it's open.
  const clients = everyone.filter((c) => c.status !== 'archived')
  const [collapsed, setCollapsed] = useState(() => readStored(COLLAPSE_KEY, false, (r) => r === '1'))
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches)
  useEffect(() => {
    const mq = window.matchMedia(PHONE)
    const on = () => setPhone(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const mini = collapsed && !phone
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      store(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })
  }

  // Phones (same as HQ): the slide-in menu is open only on the page it was opened on, and only at phone
  // width, so it closes by itself when the page changes (also Back/Forward) or the window grows.
  const { pathname } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const menuOpen = phone && openOn === pathname
  const setMenuOpen = (open: boolean) => setOpenOn(open ? pathname : null)

  // While open: Esc closes it, the page behind doesn't scroll, focus starts on the close button.
  const closeRef = useRef<HTMLButtonElement>(null)
  const burgerRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenOn(null)
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const burger = burgerRef.current
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      burger?.focus()
    }
  }, [menuOpen])

  // Which client is open? Only a real site id (32 hex): /clients/new and /clients/import are hub pages, not clients.
  const match = useMatch('/clients/:siteId/*')
  const openId = match?.params.siteId && /^[0-9a-f]{32}$/.test(match.params.siteId) ? match.params.siteId : null
  const close = () => setOpenOn(null)

  // Recently opened clients (newest first, this browser only), for the hub's short Clients list.
  // Saved when a client opens; read when the hub list shows (only shown with no client open, so it's always fresh).
  useEffect(() => {
    if (!openId) return
    const r = readRecent()
    if (r[0] !== openId) store(RECENT_KEY, JSON.stringify([openId, ...r.filter((id) => id !== openId)].slice(0, 20)))
  }, [openId])
  const recent = openId ? [] : readRecent()

  return (
    <nav
      aria-label="Main"
      // Scrolls without showing a scrollbar (same as HQ).
      className={`sticky top-0 box-border flex h-screen flex-none flex-col gap-6 overflow-y-auto overflow-x-hidden bg-vv-lavender-100 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-7 transition-[width] duration-200 motion-reduce:transition-none ${menuOpen ? 'phone:z-[70]' : 'phone:z-[35]'} phone:h-auto phone:w-auto phone:flex-row phone:flex-wrap phone:items-center phone:justify-between phone:gap-0 phone:overflow-visible phone:px-4 phone:py-2.5 phone:shadow-[0_10px_24px_-20px_rgba(75,51,181,.6)] ${
        mini ? 'w-[84px] px-3' : 'w-[272px] px-4'
      }`}
    >
      {/* Logo + "SEO HUB" */}
      <div className={`flex items-center gap-2 phone:contents ${mini ? 'flex-col' : ''}`}>
        <Link to="/" className={`flex flex-col text-vv-ink no-underline ${mini ? '' : 'px-2.5'}`} aria-label="SEO Hub home">
          {mini ? <img src="/brand/icon-192.png" alt="" className="h-10 w-10 rounded-full" /> : <Logo height={36} className="phone:hidden" />}
          <Logo height={28} className="hidden phone:inline-flex" />
          {!mini && <span className="mt-1 text-xs font-bold uppercase tracking-[0.22em] text-vv-purple-deep phone:hidden">SEO Hub</span>}
        </Link>
      </div>

      {/* Collapse button on the edge between the sidebar and the page, level with the logo (same as HQ).
          Fixed so the sidebar's scrolling doesn't clip it. Desktop only. */}
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={mini ? 'Expand the sidebar' : 'Collapse the sidebar to icons'}
        aria-pressed={mini}
        title={mini ? 'Expand' : 'Collapse'}
        className={`fixed top-[30px] z-40 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-solid border-vv-field-line bg-vv-surface text-vv-purple-deep shadow-[0_6px_16px_-8px_rgba(75,51,181,.55)] transition-[left] duration-200 hover:border-vv-purple motion-reduce:transition-none phone:hidden ${
          mini ? 'left-[68px]' : 'left-[256px]'
        }`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {mini ? <path d="m9 6 6 6-6 6" /> : <path d="m15 6-6 6 6 6" />}
        </svg>
      </button>

      {/* Phones: dark mode icon in the top bar */}
      <ThemeToggle iconOnly className="hidden phone:ml-auto phone:mr-2 phone:inline-flex phone:min-h-11 phone:min-w-11 phone:justify-center phone:px-0" />

      {/* Phones: hamburger icon only (same as HQ) */}
      <button
        ref={burgerRef}
        type="button"
        onClick={() => setMenuOpen(true)}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="vv-navlinks"
        className="hidden h-11 w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-vv-surface text-vv-purple-ink phone:inline-flex"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      </button>

      {/* Dimmed page behind the open menu; a tap closes it */}
      <div
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
        className={`hidden phone:fixed phone:inset-0 phone:z-[59] phone:block phone:bg-[rgba(42,28,110,0.28)] phone:transition-opacity phone:duration-200 motion-reduce:transition-none ${
          menuOpen ? 'phone:opacity-100' : 'phone:pointer-events-none phone:opacity-0'
        }`}
      />

      {/* Links: always shown on desktop. Phones: a panel that slides in from the right (same as HQ). */}
      <div
        id="vv-navlinks"
        role={phone ? 'dialog' : undefined}
        aria-modal={phone && menuOpen ? true : undefined}
        aria-label={phone ? 'Menu' : undefined}
        className={`contents phone:fixed phone:inset-y-0 phone:right-0 phone:z-[60] phone:box-border phone:flex phone:w-[min(320px,86vw)] phone:flex-col phone:gap-5 phone:overflow-y-auto phone:bg-vv-lavender-100 phone:px-4 phone:pb-6 phone:pt-4 phone:shadow-[-20px_0_40px_-24px_rgba(42,28,110,0.5)] phone:transition-[transform,visibility] phone:duration-200 motion-reduce:transition-none ${
          menuOpen ? 'phone:visible phone:translate-x-0' : 'phone:invisible phone:translate-x-full'
        }`}
      >
        {/* Panel header (phones): logo + close */}
        <div className="hidden items-center justify-between phone:flex">
          <Logo height={28} />
          <button
            ref={closeRef}
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-vv-surface text-vv-purple-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
            </svg>
          </button>
        </div>

        {openId ? <ClientNav siteId={openId} clients={clients} current={everyone.find((c) => c.siteId === openId)} mini={mini} onGo={close} /> : <HubNav mini={mini} onGo={close} clients={recentClients(recent, clients)} />}

        {/* Switch app: same as HQ's sidebar: one button pinned to the bottom (in the Menu on phones) that
            opens HQ's Apps page and stays signed in. */}
        <div className="sticky -bottom-7 z-[1] -mx-1 mt-auto bg-vv-lavender-100 px-1 pb-7 pt-2 phone:static phone:m-0 phone:p-0">
          <a
            href={HQ_APPS_URL}
            onClick={close}
            title={mini ? 'Switch app' : undefined}
            className={`box-border flex min-h-[46px] w-full items-center gap-3 rounded-[14px] border border-solid border-vv-field-line bg-vv-surface text-left text-[15px] font-semibold text-vv-ink no-underline hover:bg-vv-lavender hover:text-vv-ink ${
              mini ? 'justify-center px-0' : 'px-3'
            }`}
          >
            <span className="inline-flex h-[26px] w-[26px] flex-none items-center justify-center rounded-lg text-vv-purple-deep">
              <NavIcon name="apps" size={18} duotone />
            </span>
            <span className={mini ? 'sr-only' : 'whitespace-nowrap'}>Switch app</span>
          </a>
        </div>
      </div>
    </nav>
  )
}

// ---- Pieces ---------------------------------------------------------------------

/** Nav row (same as HQ): lavender pill (#BFAFFF) when active, bold. */
const rowClass = (mini: boolean, active: boolean, dim = false) =>
  `box-border flex min-h-[46px] w-full items-center gap-2.5 rounded-[14px] text-left text-[15px] text-vv-ink no-underline ${
    mini ? 'justify-center px-0' : 'justify-between px-3'
  } ${active ? 'bg-vv-lavender font-bold' : 'bg-transparent font-medium hover:bg-vv-lavender-50'} ${dim && !active ? 'text-vv-muted' : ''}`

function Item({ to, label, iconKey, mini, end, tag, onGo, alsoOn }: { to: string; label: string; iconKey: string; mini: boolean; end?: boolean; tag?: string; onGo: () => void; alsoOn?: string }) {
  // alsoOn: another address that lights this row up too (Settings on its Site connection tab).
  const here = useLocation().pathname === alsoOn
  // Under dev on the live site: greyed, "Under dev" tag, not a link (localhost keeps it clickable).
  if (tag === UNDER_DEV && !import.meta.env.DEV) {
    return (
      <span aria-disabled="true" title={`${label}: under development`} className={`${rowClass(mini, false, true)} cursor-not-allowed hover:!bg-transparent`}>
        {mini ? (
          <span className="inline-flex h-[26px] w-[26px] items-center justify-center text-vv-muted">
            <NavIcon name={ICON[iconKey] ?? 'overview'} size={18} duotone />
            <span className="sr-only">{label} (under development)</span>
          </span>
        ) : (
          <>
            <RowLabel label={label} iconKey={iconKey} active={false} className="text-vv-muted" />
            <Tag text={tag} />
          </>
        )}
      </span>
    )
  }
  return (
    <NavLink to={to} end={end} onClick={onGo} title={mini ? (tag ? `${label} (${tag})` : label) : undefined} className={({ isActive }) => rowClass(mini, isActive || here, tag === 'Later')}>
      {({ isActive }) =>
        mini ? (
          <span className={`inline-flex h-[26px] w-[26px] items-center justify-center rounded-lg text-vv-purple-deep ${isActive || here ? 'bg-vv-surface' : ''}`}>
            <NavIcon name={ICON[iconKey] ?? 'overview'} size={18} duotone />
            <span className="sr-only">{label}</span>
          </span>
        ) : (
          <>
            <RowLabel label={label} iconKey={iconKey} active={isActive || here} className="text-vv-purple-deep" />
            {tag && <Tag text={tag} />}
          </>
        )
      }
    </NavLink>
  )
}

/** Open sidebar: icon left of the label (like HQ's sidebar): a small white box behind the icon when active. The icon color comes from className. */
function RowLabel({ label, iconKey, active, className }: { label: string; iconKey: string; active: boolean; className: string }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className={`inline-flex h-[26px] w-[26px] flex-none items-center justify-center rounded-lg ${active ? 'bg-vv-surface' : 'bg-transparent'} ${className}`}>
        <NavIcon name={ICON[iconKey] ?? 'overview'} size={18} duotone />
      </span>
      <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">{label}</span>
    </span>
  )
}

function Tag({ text }: { text: string }) {
  return <span className="flex-none whitespace-nowrap rounded-full bg-vv-surface px-2 py-0.5 text-[11px] font-semibold text-vv-body">{text}</span>
}

/** Only "Later" and "Under dev" show in the sidebar; the phase of a not-built section shows on its page. */
const sidebarTag = (s: ClientSection) => (SIDEBAR_UNDER_DEV.has(s.key) ? UNDER_DEV : s.tag === 'Later' ? s.tag : undefined)

/** No client open. */
function HubNav({ mini, onGo, clients }: { mini: boolean; onGo: () => void; clients: ClientSummary[] }) {
  // Site connections + Settings sit below Recent clients (Angel, Dec 5).
  const item = (s: (typeof HUB_SECTIONS)[number]) => (
    // All clients stays active on /clients/new (the Add client page, design NewClient.png).
    <Item key={s.key} to={s.path} end={s.path === '/'} label={s.label} iconKey={s.key} mini={mini} onGo={onGo} />
  )
  return (
    <>
      <div className="flex flex-col gap-[3px]">
        <GroupHeading label="Workspace" mini={mini} />
        {HUB_SECTIONS.filter((s) => !HUB_BOTTOM.has(s.key) && !HUB_HIDDEN.has(s.key)).map(item)}
      </div>
      {/* Recent clients (Angel, Dec 5): only the last 5 opened, never the whole list (50+ clients). */}
      {clients.length > 0 && (
        <div className="flex flex-col gap-[3px]">
          <GroupHeading label="Recent clients" mini={mini} />
          {clients.map((c) => (
            <NavLink key={c.siteId} to={clientPath(c.siteId)} onClick={onGo} title={mini ? c.name : undefined} className={rowClass(mini, false)}>
              <span className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="inline-flex h-5 w-5 flex-none items-center justify-center rounded-md font-body text-[10px] font-bold text-white" style={{ background: swatch(c.siteId) }}>
                  {mini ? initials(c.name).slice(0, 1) : ''}
                </span>
                <span className={mini ? 'sr-only' : 'min-w-0 truncate text-[14px]'}>{c.name}</span>
              </span>
            </NavLink>
          ))}
          {!mini && (
            <Link to="/clients" onClick={onGo} className="px-3 py-1.5 text-[13px] font-bold text-vv-purple-deep no-underline hover:underline">
              All clients ›
            </Link>
          )}
        </div>
      )}
      <div className="flex flex-col gap-[3px]">
        <GroupHeading label="Setup" mini={mini} />
        {HUB_SECTIONS.filter((s) => HUB_BOTTOM.has(s.key)).map(item)}
      </div>
    </>
  )
}
const HUB_BOTTOM = new Set(['connections', 'settings'])

/**
 * A client open. Two areas (Angel, Nov 26), picked from the address:
 *   - Overview (/clients/{id}, /baseline, /results, /site, /notes…): results + quick access, and the Strategy Builder button.
 *   - Strategy Builder (/clients/{id}/strategy/…): Strategy home, guide, uploads, then one group per Sam day.
 */
function ClientNav({ siteId, clients, current, mini, onGo }: { siteId: string; clients: ClientSummary[]; current?: ClientSummary; mini: boolean; onGo: () => void }) {
  const base = clientPath(siteId)
  const { pathname } = useLocation()
  const inStrategy = pathname === strategyPath(siteId) || pathname.startsWith(`${strategyPath(siteId)}/`)
  const done = new Set(current?.guide.doneSteps ?? [])
  const strategyNow = strategyCurrent((n) => done.has(n))
  // No "← All clients" link (Angel, Dec 4): All clients is at the bottom of the client list. The Strategy
  // Builder keeps "← Client overview" (its only way back).

  return (
    <>
      <div className="flex flex-col gap-2">
        {inStrategy && (
          // Back to the client: a white pill, like the client switcher (Angel, Dec 8).
          <Link
            to={base}
            onClick={onGo}
            title={mini ? 'Client overview' : undefined}
            className={`box-border flex min-h-11 items-center gap-2 rounded-full border border-solid border-vv-field-line bg-vv-surface text-[14px] font-semibold text-vv-ink no-underline hover:border-vv-lavender hover:text-vv-ink ${mini ? 'justify-center px-0' : 'px-4'}`}
          >
            <span aria-hidden="true" className="text-vv-purple-deep">←</span>
            <span className={mini ? 'sr-only' : 'truncate'}>Client overview</span>
          </Link>
        )}
        {/* Title links to Strategy home: the "start here" page, hidden as a sidebar item (Dec 16). */}
        {inStrategy && !mini && (
          <Link
            to={strategyPath(siteId)}
            onClick={onGo}
            title="Strategy home: Sam's steps and what's next"
            className="mt-2 px-3 font-display text-[20px] font-semibold leading-tight text-vv-ink no-underline hover:text-vv-purple-deep"
          >
            Strategy Builder
          </Link>
        )}
        {/* Strategy Builder: no client switcher, only "← Client overview" (Angel, Dec 4). */}
        {inStrategy ? null : mini ? (
          <Link to={base} onClick={onGo} title={current?.name ?? 'Client'} className="mx-auto no-underline">
            <Avatar name={current?.name ?? '?'} />
          </Link>
        ) : (
          <ClientSwitcher siteId={siteId} current={current} clients={clients} onGo={onGo} />
        )}
      </div>

      {inStrategy ? (
        <>
          {/* Fewer headings (Angel, Dec 8): Start = Client setup (Day 1) + the top items. */}
          <div className="flex flex-col gap-[3px]">
            <GroupHeading label="Start" mini={mini} />
            {[...(STRATEGY_GROUPS.find((g) => g.key === START_GROUP)?.items ?? []), ...STRATEGY_TOP]
              .filter((s) => !SIDEBAR_HIDDEN_ITEMS.has(s.key))
              .map((s) => (
                <Item
                  key={s.key}
                  to={clientPath(siteId, s.path)}
                  end
                  label={s.label}
                  iconKey={s.key}
                  mini={mini}
                  tag={s.key === 'guide' && current ? stepDay(strategyNow) : sidebarTag(s)}
                  onGo={onGo}
                />
              ))}
          </div>
          {STRATEGY_GROUPS.filter((g) => g.key !== START_GROUP && !SIDEBAR_HIDDEN.has(g.key))
            .map((g) => ({ ...g, items: g.items.filter((s) => !SIDEBAR_HIDDEN_ITEMS.has(s.key)) }))
            .filter((g) => g.items.length > 0)
            .map((g) => (
            <Group key={g.key} group={g} siteId={siteId} mini={mini} onGo={onGo} />
          ))}
          {/* Notes & links hidden for now (page + route still work at /notes). */}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-[3px]">
            <GroupHeading label="Home" mini={mini} />
            {OVERVIEW_TOP.map((s) => (
              <Item key={s.key} to={clientPath(siteId, s.path)} end label={s.label} iconKey={s.key} mini={mini} tag={sidebarTag(s)} onGo={onGo} />
            ))}
          </div>
          {/* Strategy Builder button sits right under Website › Site check, before Client (Angel, Dec 8). */}
          {OVERVIEW_GROUPS.map((g) => (
            <Fragment key={g.key}>
              <Group group={g} siteId={siteId} mini={mini} onGo={onGo} />
              {g.key === 'ov-website' && (
                <Link
                  to={strategyPath(siteId)}
                  onClick={onGo}
                  title={mini ? 'Strategy Builder' : undefined}
                  aria-label={mini ? 'Strategy Builder' : undefined}
                  className={`box-border inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-vv-green text-[16px] font-bold text-vv-on-green no-underline hover:text-vv-on-green ${
                    mini ? 'mx-auto h-[50px] w-[50px] px-0' : 'mx-1'
                  }`}
                >
                  {mini ? <NavIcon name="plan" /> : 'Strategy Builder'}
                </Link>
              )}
            </Fragment>
          ))}
        </>
      )}
    </>
  )
}

/** Group heading (same as HQ): small grey capitals; a thin line instead when the sidebar is collapsed. */
function GroupHeading({ label, mini }: { label: string; mini: boolean }) {
  return mini ? (
    <span className="mx-2 mb-1.5 border-t border-solid border-vv-field-line" aria-hidden="true" />
  ) : (
    <span className="whitespace-nowrap px-3 pb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-vv-muted">{label}</span>
  )
}

/** A group: plain header label (no fold arrow, always open: Angel, Dec 4) and its items. */
function Group({ group: g, siteId, mini, onGo }: { group: ClientGroup; siteId: string; mini: boolean; onGo: () => void }) {
  return (
    <div className="flex flex-col gap-[3px]">
      <GroupHeading label={g.label} mini={mini} />
      {g.items.map((s) => (
        <Item key={s.key} to={clientPath(siteId, s.path)} end label={s.label} iconKey={s.key} mini={mini} tag={sidebarTag(s)} onGo={onGo} alsoOn={s.key === 'client-settings' ? clientPath(siteId, 'site') : undefined} />
      ))}
    </div>
  )
}

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-vv-green font-body text-[15px] font-bold text-vv-on-green">
      {initials(name)}
    </span>
  )
}

/**
 * Client switcher: a small "Client" label and a slim pill with the name and ▾ (Angel, Dec 4: was an avatar card). Opens a list with
 * search; switching keeps you in the same section (…/keywords/import → other client's …/keywords/import).
 * Each client in the list shows its guide step ("Day 2 · Keywords") and city; the current one has a check.
 */
function ClientSwitcher({ siteId, current, clients, onGo }: { siteId: string; current?: ClientSummary; clients: ClientSummary[]; onGo: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()
  const base = `/clients/${siteId}`
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : ''

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const term = q.trim().toLowerCase()
  const shown = term
    ? clients.filter((c) => [c.name, c.siteUrl, c.city ?? ''].some((v) => v.toLowerCase().includes(term)))
    : clients

  const go = (id: string) => {
    setOpen(false)
    setQ('')
    if (id !== siteId) navigate(`/clients/${id}${rest}`) // same page, other client (…/strategy/keywords → its Matrix)
    onGo()
  }

  const name = current?.name ?? 'Loading…'

  return (
    <div ref={box} className="relative flex flex-col gap-1.5">
      <span className="px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-vv-muted">Client</span>
      {/* Slim pill like the house Select (Angel, Dec 4): no avatar, name on one line, ▾. */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Client: ${name}. Switch client`}
        title={name}
        className="box-border flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-full border border-solid border-vv-field-line bg-vv-surface py-0 pl-4 pr-3.5 text-left font-body text-[14px] font-bold text-vv-ink hover:border-vv-lavender"
      >
        <span className="min-w-0 truncate">{name}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none text-vv-purple-deep transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div id={listId} className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 flex flex-col gap-1.5 rounded-[20px] border border-solid border-vv-line bg-vv-surface p-1.5 shadow-[0_20px_40px_-18px_rgba(42,28,110,0.35)] phone:static phone:mt-1.5">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && shown[0]) {
                e.preventDefault()
                go(shown[0].siteId)
              }
            }}
            placeholder="Search clients"
            aria-label="Search clients"
            className="box-border min-h-10 w-full rounded-xl border-[1.5px] border-solid border-vv-field-line bg-vv-field px-3 font-body text-[14px] text-vv-ink"
          />
          <ul aria-label="Clients" className="m-0 flex max-h-64 list-none flex-col gap-0.5 overflow-y-auto p-0">
            {shown.length === 0 && <li className="px-3 py-2 text-[14px] text-vv-muted">No client matches “{q.trim()}”.</li>}
            {shown.map((c) => (
              <li key={c.siteId}>
                <button
                  type="button"
                  onClick={() => go(c.siteId)}
                  aria-current={c.siteId === siteId ? 'true' : undefined}
                  className={`box-border flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-0 px-3 py-1.5 text-left font-body ${
                    c.siteId === siteId ? 'bg-vv-lavender-100 dark:bg-vv-lavender-200' : 'bg-transparent hover:bg-vv-lavender-50'
                  }`}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className={`line-clamp-2 text-[14px] leading-tight ${c.siteId === siteId ? 'font-bold text-vv-purple-ink' : 'font-semibold text-vv-ink'}`}>{c.name}</span>
                    <span className="truncate text-[12px] text-vv-body">
                      {[stepLabel(c.guide.current), [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {c.siteId === siteId && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-vv-purple-deep">
                      <path d="M5 12.5 10 17l9-10" />
                    </svg>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <Link to="/clients" onClick={() => { setOpen(false); onGo() }} className="px-3 py-1.5 text-[13px] font-bold text-vv-purple-deep no-underline hover:underline">
            All clients ›
          </Link>
        </div>
      )}
    </div>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[a-z0-9]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
