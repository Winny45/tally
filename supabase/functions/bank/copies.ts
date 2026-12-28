// NatWest lists some card payments twice: an early copy with a bare name ("NANDOS.CO.UK") and, once settled, the
// full entry with the card and its date in front ("1126 19DEC26 NANDOS.CO.UK LONDON GB"). Both have their own id.
export interface Entry { external_id: string; date: string; amount: number; description: string }

const CARD_DATE = /^\d{4} \d{2}[A-Z]{3}\d{2} /
const DAYS = 5
const gap = (a: Entry, b: Entry) => Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 86400_000

/**
 * Early copies that have a settled entry, as copy id → settled id. Each settled entry accounts for one copy at most, and
 * never for a later payment: buying the same thing again the next day is a new purchase.
 */
export function earlyCopies(entries: Entry[]): Map<string, string> {
  const unique = [...new Map(entries.map(e => [e.external_id, e])).values()]
  const settled = unique.filter(e => CARD_DATE.test(e.description))
  const used = new Set<string>()
  const out = new Map<string, string>()
  for (const copy of unique) {
    const name = copy.description.trim().toUpperCase()
    if (!name || CARD_DATE.test(copy.description)) continue
    const match = settled.filter(s => !used.has(s.external_id) && Number(s.amount) === Number(copy.amount) && s.date >= copy.date && gap(s, copy) <= DAYS
      && `${s.description.replace(CARD_DATE, '').toUpperCase()} `.startsWith(`${name} `)).sort((a, b) => gap(a, copy) - gap(b, copy))[0]
    if (!match) continue
    used.add(match.external_id)
    out.set(copy.external_id, match.external_id)
  }
  return out
}
