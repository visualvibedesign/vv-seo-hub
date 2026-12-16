import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import AppLayout from './components/layout/AppLayout'
import RequireSession from './components/layout/RequireSession'
import { BootLoader } from './components/ui/Loading'

// One route per page in src/pages (same pattern as HQ: each page downloads when first opened).
// Sign in is a full page with no sidebar; every other page needs the team password (RequireSession)
// and sits inside AppLayout (sidebar + main area).
const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default })

const router = createBrowserRouter([
  // Public
  { path: '/login', lazy: page(() => import('./pages/LoginPage')), hydrateFallbackElement: <BootLoader /> },
  // Signed in only
  {
    element: <RequireSession />,
    hydrateFallbackElement: <BootLoader />,
    children: [
      // 2g · a monthly report laid out for A4 ("Save as PDF"): signed in like every page, but no sidebar.
      { path: '/clients/:siteId/results/:reportId/print', lazy: page(() => import('./pages/client/ReportPrintPage')) },
      {
        element: <AppLayout />,
        children: [
          { path: '/', lazy: page(() => import('./pages/HomePage')) },
          { path: '/clients', lazy: page(() => import('./pages/ClientsPage')) },
          { path: '/compare', lazy: page(() => import('./pages/ComparePage')) },
          { path: '/clients/new', lazy: page(() => import('./pages/AddClientPage')) },
          { path: '/clients/import', lazy: page(() => import('./pages/AddClientsCsvPage')) },
          { path: '/templates', lazy: page(() => import('./pages/TemplatesPage')) },
          { path: '/templates/new', lazy: page(() => import('./pages/TemplateEditorPage')) },
          { path: '/templates/:id/edit', lazy: page(() => import('./pages/TemplateEditorPage')) },
          // Settings: Industries, Claude usage, Automation (phase 5 card). /automation is now a Settings card.
          { path: '/reports', lazy: page(() => import('./pages/ReportsPage')) },
          { path: '/connections', lazy: page(() => import('./pages/ConnectionsPage')) },
          { path: '/settings', lazy: page(() => import('./pages/SettingsPage')) },
          { path: '/automation', element: <Navigate to="/settings" replace /> },
          // Client setup (Strategy Builder › Day 1) is the client form: its own page frame (title, breadcrumb, save bar).
          { path: '/clients/:siteId/strategy/setup', lazy: page(() => import('./pages/ClientFormPage')) },
          // A client: /clients/{site id} = the client Overview (results + quick access; the address the agency hub and
          // Vibe SEO plugin link to). /clients/{site id}/strategy/… = the Strategy Builder. See src/lib/clientSetup.ts.
          {
            path: '/clients/:siteId',
            lazy: page(() => import('./components/layout/ClientLayout')),
            children: [
              // Overview area
              { index: true, lazy: page(() => import('./pages/client/OverviewPage')) },
              { path: 'needs-you', lazy: page(() => import('./pages/client/NeedsYouPage')) },
              { path: 'vibe-seo', lazy: page(() => import('./pages/client/VibeSeoPage')) },
              { path: 'baseline', lazy: page(() => import('./pages/client/BaselinePage')) },
              { path: 'results', lazy: page(() => import('./pages/client/ResultsPage')) },
              { path: 'site-check', lazy: page(() => import('./pages/client/SiteCheckPage')) },
              { path: 'notes', lazy: page(() => import('./pages/client/NotesPage')) },
              { path: 'site', lazy: page(() => import('./pages/client/ConnectionPage')) },
              { path: 'conversions', lazy: page(() => import('./pages/client/ConversionsPage')) },
              { path: 'page-traffic', lazy: page(() => import('./pages/client/PageTrafficPage')) },
              { path: 'settings', lazy: page(() => import('./pages/client/ClientSettingsPage')) },
              // Strategy Builder
              { path: 'strategy', lazy: page(() => import('./pages/client/StrategyHomePage')) },
              { path: 'strategy/guide', lazy: page(() => import('./pages/client/GuidePage')) },
              { path: 'strategy/uploads', lazy: page(() => import('./pages/client/UploadsPage')) },
              { path: 'strategy/keywords', lazy: page(() => import('./pages/client/MatrixPage')) },
              { path: 'strategy/keywords/import', lazy: page(() => import('./pages/client/ImportPage')) },
              { path: 'strategy/keywords/database', lazy: page(() => import('./pages/client/DatabasePage')) },
              { path: 'strategy/keywords/clusters', lazy: page(() => import('./pages/client/ClustersPage')) },
              { path: 'strategy/pages', lazy: page(() => import('./pages/client/SitemapPage')) },
              { path: 'strategy/plan', lazy: page(() => import('./pages/client/SitePlanPage')) },
              { path: 'strategy/briefs', lazy: page(() => import('./pages/client/BriefsPage')) },
              { path: 'strategy/gbp', lazy: page(() => import('./pages/client/GbpCheckPage')) },
              { path: 'strategy/links', lazy: page(() => import('./pages/client/LinksPage')) },
              { path: 'strategy/gbp-care', lazy: page(() => import('./pages/client/GbpCarePage')) },
              { path: 'strategy/*', lazy: page(() => import('./pages/client/ComingSoonPage')) },
              // Old addresses (edit, guide, uploads, keywords…, reports, review…) → their new place, query kept.
              { path: '*', lazy: page(() => import('./pages/client/LegacyRedirect')) },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default function App() {
  return <RouterProvider router={router} />
}
