// The hub's date toggle (This week / 30 days), shared by Overview and Compare clients and remembered in this browser.
import { useState } from 'react'
import type { HubRange } from '../types/seo'

const KEY = 'seo-hub:overview-range'

function stored(): HubRange {
  try {
    return localStorage.getItem(KEY) === '30d' ? '30d' : 'week'
  } catch {
    return 'week'
  }
}

export function useHubRange(): [HubRange, (r: HubRange) => void] {
  const [range, setRange] = useState<HubRange>(stored)
  const set = (r: HubRange) => {
    setRange(r)
    try {
      localStorage.setItem(KEY, r)
    } catch {
      /* private mode: just not remembered */
    }
  }
  return [range, set]
}
