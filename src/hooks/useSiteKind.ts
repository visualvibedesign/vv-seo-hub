import { useSearchParams } from 'react-router'
import type { ClientDetail, SiteKind } from '../types/seo'

/** Live or Staging, from ?on=staging. Always Live for a client without a staging site. */
export function useSiteKind(c: ClientDetail): { kind: SiteKind; url: string; setKind: (k: SiteKind) => void } {
  const [params, setParams] = useSearchParams()
  const kind: SiteKind = c.staging && params.get('on') === 'staging' ? 'staging' : 'live'
  const setKind = (k: SiteKind) => {
    const next = new URLSearchParams(params)
    if (k === 'staging') next.set('on', 'staging')
    else next.delete('on')
    setParams(next, { replace: true })
  }
  return { kind, url: kind === 'staging' ? c.staging!.siteUrl : c.siteUrl, setKind }
}
