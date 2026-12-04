import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead } from '../../components/overview/OverviewParts'
import AccountsCard from '../../components/client/AccountsCard'
import SettingsTabs from '../../components/client/SettingsTabs'

// Client › Settings (/clients/{site id}/settings, Angel Dec 4): the client's account checklist (moved off the Overview).
// Side menu: Accounts (here) · Site connection (/site, Angel Dec 5: moved in from the sidebar).
export default function ClientSettingsPage() {
  const c = useClientContext()
  return (
    <>
      <PageHead lead="Client" accent="settings." sub="The tools the agency needs access to for this client: status and links only." />
      <SettingsTabs siteId={c.siteId}>
        <div className="max-w-[880px]">
          <AccountsCard client={c} />
        </div>
      </SettingsTabs>
    </>
  )
}
