import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead } from '../../components/overview/OverviewParts'
import AccountsCard from '../../components/client/AccountsCard'

// Client › Settings (/clients/{site id}/settings, Angel Dec 4): the client's account checklist (moved off the Overview).
export default function ClientSettingsPage() {
  const c = useClientContext()
  return (
    <>
      <PageHead lead="Client" accent="settings." sub="The tools the agency needs access to for this client: status and links only." />
      <div className="max-w-[880px]">
        <AccountsCard client={c} />
      </div>
    </>
  )
}
