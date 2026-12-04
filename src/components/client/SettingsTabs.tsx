import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { clientPath } from '../../lib/clientSetup'

// Client › Settings side menu (Angel, Dec 5): Accounts (/settings) and Site connection (/site, its old address kept so every
// link to it still works). A plain side menu left of the page: no card, no divider line, a purple bar
// left of the active item; it stays in view while the page scrolls (Angel).
// Phone: the menu sits above the page as a scrollable row. Links, not buttons: each item is its own page.
const ITEMS = [
  { path: 'settings', label: 'Accounts' },
  { path: 'site', label: 'Site connection' },
]

export default function SettingsTabs({ siteId, children }: { siteId: string; children: ReactNode }) {
  return (
    <div className="grid items-start gap-4 md:grid-cols-[180px_minmax(0,1fr)] md:gap-8">
      <nav
        aria-label="Client settings"
        className="flex max-w-full overflow-x-auto md:sticky md:top-4 md:flex-col md:overflow-visible"
      >
        {ITEMS.map((t) => (
          <NavLink
            key={t.path}
            to={clientPath(siteId, t.path)}
            end
            className={({ isActive }) =>
              `inline-flex min-h-11 flex-none items-center whitespace-nowrap border-0 border-b-[3px] border-solid px-4 text-[15px] no-underline md:border-b-0 md:border-l-[3px] ${
                isActive ? 'border-vv-purple font-bold text-vv-ink' : 'border-transparent font-medium text-vv-body hover:text-vv-ink'
              }`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  )
}
