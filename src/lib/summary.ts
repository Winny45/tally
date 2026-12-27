import { smartSort } from './categories'
import { absorb, estimatedBalance, isEstimated, mirroredAsTransfers, newMirrors, withTxns } from './estimated'
import { billsBefore, budgetStatuses, leftToSpend } from './tracking'
import type { Tables } from './types'
import { addDays, round2, today } from './util'

export { setTimeZone } from './util'

/**
 * The short money summary the `jarvis-summary` edge function hands to Jarvis. Everything here is public to
 * whoever holds the key, so it carries figures only: no transactions, account names, balances or ids.
 * After changing this file or anything it uses, run `npm run build:summary` and deploy the function again.
 */
export interface JarvisSummary {
  v: 1
  asOf: string
  currency: 'GBP'
  /** null when Tally knows of no regular pay; "left to spend" then runs to the end of the month, as on Home. */
  payday: string | null
  /** Pounds. null when there are no accounts to work it out from. */
  leftToSpend: number | null
  bills: { name: string; amount: number; due: string }[]
  budgets: { name: string; spent: number; limit: number }[]
}

const BILL_DAYS = 31
const MAX_ROWS = 20

/** What the app does to freshly loaded data (see `reload` in store.tsx), without saving anything. */
async function settle(raw: Tables): Promise<Tables> {
  let db = withTxns(raw, smartSort(raw, false))
  for (const a of raw.accounts.filter(isEstimated)) {
    const mirrors = await newMirrors(db, a)
    db = withTxns(db, [...mirrors, ...absorb(db, a.id, mirrors), ...mirroredAsTransfers(db, mirrors)])
    const balance = estimatedBalance(db, a.id)
    db = { ...db, accounts: db.accounts.map(x => (x.id === a.id ? { ...x, balance } : x)) }
  }
  return db
}

export async function jarvisSummary(raw: Tables): Promise<JarvisSummary> {
  const db = await settle(raw)
  const lts = leftToSpend(db)
  return {
    v: 1,
    asOf: new Date().toISOString(),
    currency: 'GBP',
    payday: lts.pay.source === 'month-end' ? null : lts.pay.date,
    leftToSpend: db.accounts.length ? lts.left : null,
    bills: billsBefore(db, addDays(today(), BILL_DAYS + 1)).slice(0, MAX_ROWS)
      .map(({ r, due }) => ({ name: r.name, amount: round2(r.amount), due })),
    budgets: budgetStatuses(db).slice(0, MAX_ROWS)
      .map(b => ({ name: b.budget.category, spent: round2(b.spent), limit: round2(b.budget.monthly_limit) })),
  }
}
