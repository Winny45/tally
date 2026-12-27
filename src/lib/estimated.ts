import Papa from 'papaparse'
import { parseDate } from './csv'
import type { Account, Tables, Txn } from './types'
import { daysBetween, round2, sum, today } from './util'

/**
 * An "estimated" account is one no bank feed can reach (Chase UK). Its history is pieced together from
 * what the linked accounts show: every payment to or from it there is mirrored here, TfL top-ups can be
 * imported, and "Set actual balance" adds a correction so the running total matches the bank's own app.
 * Its balance is always the sum of its transactions, so every device works it out the same way.
 */
export const isEstimated = (a: Account | undefined) => a?.source === 'estimated'

/** Transactions that never came from a bank feed and keep the description they were given. */
export const OWN_SOURCES = new Set(['mirror', 'adjustment', 'tfl'])

const CHASE = /\bCHASE\b/i
const prettyBank = (s: string) => (/natwest/i.test(s) ? 'NatWest' : s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'another account')

/** A stable id derived from a key, so two devices creating the same mirror produce the same row. */
async function stableId(key: string) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].slice(0, 16)
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = h.map(b => b.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

export const estimatedBalance = (db: Tables, accountId: string) =>
  round2(sum(db.transactions.filter(t => t.account_id === accountId).map(t => t.amount)))

/** New mirror transactions for payments between linked accounts and the estimated Chase account. */
export async function newMirrors(db: Tables, chase: Account): Promise<Txn[]> {
  const have = new Set(db.transactions.filter(t => t.account_id === chase.id).map(t => t.external_id))
  const byId = new Map(db.accounts.map(a => [a.id, a]))
  const out: Txn[] = []
  for (const t of db.transactions) {
    const from = byId.get(t.account_id)
    if (!from || isEstimated(from) || OWN_SOURCES.has(t.source) || !CHASE.test(t.description)) continue
    const external_id = `mirror:${t.id}`
    if (have.has(external_id)) continue
    const bank = prettyBank(from.institution || from.name)
    out.push({
      id: await stableId(`${chase.id}:${external_id}`), account_id: chase.id, date: t.date, amount: round2(-t.amount),
      description: t.amount < 0 ? `Transfer from ${bank}` : `Transfer to ${bank}`,
      category: 'Transfers', notes: '', source: 'mirror', external_id,
    })
  }
  return out
}

/** The linked-bank side of new mirrors, marked as transfers where the bank's wording didn't make that clear, so moving money to Chase never counts as spending. */
export function mirroredAsTransfers(db: Tables, mirrors: Txn[]): Txn[] {
  const ids = new Set(mirrors.map(m => m.external_id?.replace('mirror:', '')))
  return db.transactions.filter(t => ids.has(t.id) && ['', 'Other', 'Income', 'People'].includes(t.category)).map(t => ({ ...t, category: 'Transfers' }))
}

/**
 * "Set actual balance" records what the bank's app said that day, so anything learned later about the days
 * before it was already part of that figure. This returns the corrections, changed to absorb such late arrivals
 * (an old TfL top-up, a slow transfer), so the balance stays where it was matched. Same-day changes still count,
 * because there is no telling which side of the match they fell.
 */
export function absorb(db: Tables, accountId: string, changes: { date: string; amount: number }[]): Txn[] {
  const fixes = db.transactions.filter(t => t.account_id === accountId && t.source === 'adjustment').sort((a, b) => a.date.localeCompare(b.date))
  const out = new Map<string, Txn>()
  for (const c of changes) {
    const fix = fixes.find(f => f.date > c.date)
    if (!fix) continue
    const cur = out.get(fix.id) ?? fix
    out.set(fix.id, { ...cur, amount: round2(cur.amount - c.amount) })
  }
  return [...out.values()].filter(f => f.amount !== fixes.find(x => x.id === f.id)!.amount)
}

/** `db` with these transactions added, or replaced where the id already exists. */
export const withTxns = (db: Tables, rows: Txn[]): Tables => ({ ...db, transactions: [...new Map([...db.transactions, ...rows].map(t => [t.id, t])).values()] })

/** A correction that makes the account's total equal what the bank's app says today. Kept even when it is £0, as the record of the match. */
export function correction(db: Tables, chase: Account, actual: number, pending: Txn[] = []): Txn {
  const diff = round2(actual - estimatedBalance(db, chase.id) - sum(pending.map(t => t.amount)))
  return {
    id: crypto.randomUUID(), account_id: chase.id, date: today(), amount: diff,
    description: 'Balance matched to the Chase app', category: 'Transfers', notes: '', source: 'adjustment', external_id: null,
  }
}

export interface TflResult { rows: Txn[]; paidElsewhere: number; duplicates: number; found: number }

/**
 * Reads TfL's journey-and-payment history CSV and keeps only the top-ups, which are what leave the Chase
 * account. A top-up already visible in a linked account (paid from NatWest, say) is skipped, so nothing
 * is counted twice.
 */
export async function importTfl(file: File, chase: Account, db: Tables): Promise<TflResult> {
  const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true })
  const headers = parsed.meta.fields ?? []
  const col = (re: RegExp) => headers.find(h => re.test(h.trim()))
  const dateCol = col(/^date/i)
  const textCols = headers.filter(h => /journey|action|description|note|type|details/i.test(h))
  const moneyCols = [col(/credit/i), col(/^amount/i), col(/top.?up/i), col(/charge/i), col(/price|fare|payment/i)].filter(Boolean) as string[]
  if (!dateCol || !moneyCols.length)
    throw new Error(`This doesn't look like a TfL history file. It needs a date column and an amount, charge or credit column. Found: ${headers.join(', ')}`)

  const have = new Set(db.transactions.filter(t => t.account_id === chase.id).map(t => t.external_id))
  const elsewhere = db.transactions.filter(t => t.account_id !== chase.id && /TFL|OYSTER|TRANSPORT FOR LONDON/i.test(t.description) && t.amount < 0)
  const usedElsewhere = new Set<string>() // each payment in a linked account explains one top-up, not every one nearby
  const counts = new Map<string, number>()
  const res: TflResult = { rows: [], paidElsewhere: 0, duplicates: 0, found: 0 }
  for (const r of parsed.data) {
    const text = [...textCols, ...headers].map(h => r[h] ?? '').join(' ')
    if (!/top.?up/i.test(text)) continue
    const date = parseDate(r[dateCol] ?? '')
    const amount = moneyCols.map(c => Math.abs(Number(String(r[c] ?? '').replace(/[£,\s]/g, '')))).find(n => Number.isFinite(n) && n > 0)
    if (!date || !amount) continue
    res.found++
    const gap = (t: Txn) => Math.abs(daysBetween(t.date, date))
    const paid = elsewhere.filter(t => !usedElsewhere.has(t.id) && Math.abs(-t.amount - amount) < 0.005 && gap(t) <= 3).sort((a, b) => gap(a) - gap(b))[0]
    if (paid) { usedElsewhere.add(paid.id); res.paidElsewhere++; continue }
    const key = `${date}|${amount}`
    const n = (counts.get(key) ?? 0) + 1
    counts.set(key, n)
    const external_id = `tfl:${key}|${n}`
    if (have.has(external_id)) { res.duplicates++; continue }
    res.rows.push({
      id: await stableId(`${chase.id}:${external_id}`), account_id: chase.id, date, amount: round2(-amount),
      description: 'TfL Oyster auto top-up', category: 'Transport', notes: '', source: 'tfl', external_id,
    })
  }
  return res
}
