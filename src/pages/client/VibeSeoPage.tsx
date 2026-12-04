import { Navigate } from 'react-router'
import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead } from '../../components/overview/OverviewParts'
import VibeSeo from '../../components/overview/VibeSeo'

// Vibe SEO (/clients/{site id}/vibe-seo): Claude's read of everything this client has in SEO Hub (what's in the data,
// where Sam's steps stand, next moves). Was an Overview tab; own page in the sidebar since Angel, Dec 4.
// Under dev (Angel, Dec 4): only opens on localhost; on the live site the URL goes back to the Overview and the
// sidebar item is greyed out (SIDEBAR_UNDER_DEV in Sidebar.tsx).

export default function VibeSeoPage() {
  const c = useClientContext()
  if (!import.meta.env.DEV) return <Navigate to={`/clients/${c.siteId}`} replace />
  return (
    <>
      <PageHead lead="Vibe SEO," accent="what’s next." sub={`A summary of everything ${c.name} has so far: keywords, pages, GBP, links, numbers and Sam’s steps.`} />
      <VibeSeo siteId={c.siteId} />
    </>
  )
}
