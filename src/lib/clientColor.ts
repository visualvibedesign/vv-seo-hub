// Client color: the small square next to a client's name. Picked on Client setup (seo_clients.color, migration 0030);
// a client with none gets an automatic one from its site id (same client = same color everywhere).

/** Colors offered on Client setup (also the automatic ones). */
export const CLIENT_COLORS: { hex: string; label: string }[] = [
  { hex: '#7C5CE6', label: 'Purple' },
  { hex: '#4B33B5', label: 'Dark purple' },
  { hex: '#C9B8F2', label: 'Lavender' },
  { hex: '#E58BB5', label: 'Pink' },
  { hex: '#F2895B', label: 'Orange' },
  { hex: '#BAD657', label: 'Green' },
  { hex: '#4FB3A9', label: 'Teal' },
  { hex: '#8FA8E8', label: 'Blue' },
  { hex: '#AFAFAF', label: 'Gray' },
]

/** Automatic colors, in their original order (changing it would recolor every client without a pick). */
const AUTO = ['#7C5CE6', '#8FA8E8', '#F2895B', '#C9B8F2', '#AFAFAF', '#4FB3A9', '#BAD657', '#E58BB5']

export const isHexColor = (s: unknown): s is string => typeof s === 'string' && /^#[0-9A-Fa-f]{6}$/.test(s)

/** The client's own color, else the automatic one from its site id. */
export function clientColor(c: { siteId: string; color?: string | null }): string {
  if (isHexColor(c.color)) return c.color
  let h = 0
  for (const ch of c.siteId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AUTO[h % AUTO.length]
}
