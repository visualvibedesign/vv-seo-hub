// The client Overview's tab (Search / Traffic / Local / Progress) is remembered in this browser. Other pages (Needs
// you) save a tab here and then open the Overview, so it opens on that tab.

export const OVERVIEW_TAB_KEY = 'seo-hub:overview-tab'

export function saveOverviewTab(tab: string) {
  try {
    localStorage.setItem(OVERVIEW_TAB_KEY, tab)
  } catch {
    /* private mode: just not remembered */
  }
}
