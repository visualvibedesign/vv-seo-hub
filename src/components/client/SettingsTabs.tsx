import { NavLink } from 'react-router'
import { clientPath } from '../../lib/clientSetup'

// Client › Settings tabs (Angel, Dec 5): Accounts (/settings) and Site connection (/site, its old address kept so every
// link to it still works). Same underline look as the Overview tabs. Links, not buttons: each tab is its own page.
const TABS = [
  { path: 'settings', label: 'Accounts' },
  { path: 'site', label: 'Site connection' },
]

export default function SettingsTabs({ siteId }: { siteId: string }) {
  return (
    <nav aria-label="Client settings" className="flex max-w-full gap-1 overflow-x-auto border-0 border-b border-solid border-vv-line">
      {TABS.map((t) => (
        <NavLink
          key={t.path}
          to={clientPath(siteId, t.path)}
          end
          className={({ isActive }) =>
            `-mb-px inline-flex min-h-11 flex-none items-center border-0 border-b-[3px] border-solid px-4 font-body text-[15px] no-underline ${
              isActive ? 'border-vv-purple font-bold text-vv-ink' : 'border-transparent font-semibold text-vv-body hover:border-vv-field-line hover:text-vv-ink'
            }`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
