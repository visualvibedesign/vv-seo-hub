import { Navigate } from 'react-router'
import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead } from '../../components/overview/OverviewParts'
import VibeChat from '../../components/overview/VibeChat'
import VibeSeo from '../../components/overview/VibeSeo'

// Vibe SEO (/clients/{site id}/vibe-seo): a chat about this client, laid out like HQ's Ask Vibe page (Angel, Dec 4):
// the chat on the left, Claude's saved summary + "Good to know" on the right. Read-only on client data.
// Under dev (Angel, Dec 4): only opens on localhost; on the live site the URL goes back to the Overview and the
// sidebar item is greyed out (SIDEBAR_UNDER_DEV in Sidebar.tsx).

export default function VibeSeoPage() {
  const c = useClientContext()
  if (!import.meta.env.DEV) return <Navigate to={`/clients/${c.siteId}`} replace />
  return (
    <>
      <PageHead lead="Vibe SEO," accent="what’s next." sub={`Ask anything about ${c.name}: keywords, pages, GBP, links, numbers and Sam’s steps.`}>
        <span className="flex flex-col rounded-[20px] bg-vv-lavender-100 px-4 py-3 text-vv-purple-ink">
          <strong className="text-sm">Read-only helper</strong>
          <span className="text-xs">Answers questions. It never changes the client.</span>
        </span>
      </PageHead>

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Chat with Vibe SEO" className="flex min-w-0 flex-[3_1_520px] flex-col rounded-3xl border border-solid border-vv-line bg-vv-surface p-5 phone:p-4">
          <VibeChat key={c.siteId} siteId={c.siteId} clientName={c.name} />
        </section>

        <aside className="flex min-w-0 flex-[2_1_280px] flex-col gap-4">
          <VibeSeo siteId={c.siteId} />
          <section className="flex flex-col gap-2 rounded-3xl bg-vv-lavender-100 p-5 text-sm leading-normal text-vv-body">
            <h2 className="m-0 text-base font-bold text-vv-purple-ink">Good to know</h2>
            <ul className="m-0 flex flex-col gap-1.5 pl-5">
              <li>Vibe only reads. It never changes the client.</li>
              <li>Answers come from what’s in SEO Hub right now. Never the address, emails, phone numbers, account links or notes.</li>
              <li>Each answer shows its cost and is logged in Settings › Claude usage.</li>
              <li>The chat isn’t saved: refreshing the page starts a new one.</li>
            </ul>
          </section>
        </aside>
      </div>
    </>
  )
}
