import { byCategory, cashAvailable, dueDates, isCost, isIncome, isShare, isSpend, paySchedule } from './analytics'
import { merchantKey, merchantName } from './categories'
import { isEstimated } from './estimated'
import type { Account, Budget, Frequency, Recurring, Tables, Txn } from './types'
import { addDays, addMonths, daysBetween, fmtDate, monthStart, round2, sum, today, weekStart } from './util'

// ---------------------------------------------------------------- payday and "left to spend"

export interface Payday {
  date: string
  /** set: you told Tally; detected: spotted in your income; month-end: no regular pay found */
  source: 'set' | 'detected' | 'month-end'
  name?: string
  amount?: number
  frequency?: Frequency
  recurring?: Recurring
}

const median = (ns: number[]) => [...ns].sort((a, b) => a - b)[Math.floor(ns.length / 2)]

/** Regular pay spotted in the transactions: the biggest income that repeats roughly monthly, four-weekly or weekly. */
export function detectPay(db: Tables): { name: string; amount: number; frequency: Frequency; last: string } | null {
  const since = addDays(today(), -120)
  const groups = new Map<string, Txn[]>()
  for (const t of db.transactions) {
    if (!isIncome(t) || t.amount < 100 || t.date < since || t.category === 'People') continue
    const k = merchantKey(t.description)
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  let best: { name: string; amount: number; frequency: Frequency; last: string } | null = null
  for (const list of groups.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => a.date.localeCompare(b.date))
    const gap = median(list.slice(1).map((t, i) => daysBetween(list[i].date, t.date)))
    const frequency: Frequency | null = gap >= 26 && gap <= 35 ? 'monthly' : gap >= 6 && gap <= 8 ? 'weekly' : gap >= 13 && gap <= 15 ? 'fortnightly' : null
    if (!frequency) continue
    const last = list[list.length - 1]
    const amount = round2(median(list.map(t => t.amount)))
    if (!best || amount > best.amount) best = { name: merchantName(last.description), amount, frequency, last: last.date }
  }
  return best
}

/** The next date strictly after today that money is expected in. */
export function nextPayday(db: Tables): Payday {
  const t = today()
  // Your main income is the biggest one; where its amount is due to change, the one that applies next counts.
  const names = new Set(db.recurring.map(r => r.name.trim().toLowerCase()))
  const next = [...names].flatMap(n => paySchedule(db.recurring.filter(r => r.name.trim().toLowerCase() === n), addDays(t, 1), 1)).sort((a, b) => b.r.amount - a.r.amount)[0]
  const set = next?.r
  if (set) {
    return { date: next.date, source: 'set', name: set.name, amount: set.amount, frequency: set.frequency, recurring: set }
  }
  const found = detectPay(db)
  if (found) {
    return { date: dueDates(found.last, found.frequency, addDays(t, 1), 1)[0], source: 'detected', name: found.name, amount: found.amount, frequency: found.frequency }
  }
  // The 1st, so bills due on the last day of the month still count.
  return { date: addMonths(monthStart(t), 1), source: 'month-end' }
}

export interface DueBill { r: Recurring; due: string }

/** Every bill or subscription payment still to come before `until` (a payment due today that has already gone out is skipped). */
export function billsBefore(db: Tables, until: string): DueBill[] {
  const t = today()
  const out: DueBill[] = []
  for (const r of db.recurring) {
    if (!r.active || r.kind === 'income') continue
    const dates = dueDates(r.next_due, r.frequency, t, 60)
    if (dates[0] === t && db.transactions.some(x => x.date === t && x.amount < 0 && Math.abs(-x.amount - r.amount) <= Math.max(1, r.amount * 0.05))) dates.shift()
    for (const due of dates) if (due < until) out.push({ r, due })
  }
  return out.sort((a, b) => a.due.localeCompare(b.due))
}

export interface LeftToSpend {
  pay: Payday
  days: number
  cash: number
  bills: DueBill[]
  billsTotal: number
  cardsOwed: number
  left: number
  perDay: number
  /** today's spending, leaving out bills Tally already sets money aside for */
  spentToday: number
  /** the daily share as it stood this morning, before today's spending came off */
  todayAllowance: number
}

/** What is genuinely free to spend before payday: current-account money, minus bills still to come, minus card balances owed. */
export function leftToSpend(db: Tables): LeftToSpend {
  const pay = nextPayday(db)
  const t = today()
  const days = Math.max(1, daysBetween(t, pay.date))
  const cash = cashAvailable(db.accounts)
  const bills = billsBefore(db, pay.date)
  const billsTotal = round2(sum(bills.map(b => b.r.amount)))
  const cardsOwed = round2(-sum(db.accounts.filter(a => a.type === 'credit' && a.balance < 0).map(a => a.balance)))
  const left = round2(cash - billsTotal - cardsOwed)
  const billKeys = new Set(db.recurring.filter(r => r.active && r.kind !== 'income').map(r => merchantKey(r.name)))
  const spentToday = round2(-sum(db.transactions.filter(x => x.date === t && isSpend(x) && !billKeys.has(merchantKey(x.description))).map(x => x.amount)))
  return { pay, days, cash, bills, billsTotal, cardsOwed, left, perDay: round2(left / days), spentToday, todayAllowance: round2((left + spentToday) / days) }
}

// ---------------------------------------------------------------- budgets

export interface BudgetStatus {
  budget: Budget
  spent: number
  left: number
  projected: number
  state: 'over' | 'pace' | 'ok'
  /** how far through the month we are, 0–1, for the "today" marker on the bar */
  monthDone: number
}

export function budgetStatuses(db: Tables): BudgetStatus[] {
  const t = today(), m0 = monthStart(t)
  const day = daysBetween(m0, t) + 1, inMonth = daysBetween(m0, addMonths(m0, 1))
  const spent = new Map(byCategory(db.transactions, m0, t).map(c => [c.category, c.total]))
  const rank = { over: 0, pace: 1, ok: 2 }
  return db.budgets.map(b => {
    const s = spent.get(b.category) ?? 0
    // Too early in the month to judge the pace from a few days.
    const projected = round2(day >= 7 ? (s / day) * inMonth : s)
    const state: BudgetStatus['state'] = s > b.monthly_limit ? 'over' : projected > b.monthly_limit * 1.05 ? 'pace' : 'ok'
    return { budget: b, spent: s, left: round2(b.monthly_limit - s), projected, state, monthDone: day / inMonth }
  }).sort((a, b) => rank[a.state] - rank[b.state] || b.spent / b.budget.monthly_limit - a.spent / a.budget.monthly_limit)
}

/** Day-to-day categories worth a limit; fixed costs like rent and bills are tracked under Bills instead. */
const FLEXIBLE = new Set(['Groceries', 'Eating out', 'Nights out', 'Shopping', 'Transport', 'Entertainment', 'Health & fitness', 'Travel', 'Other'])

/** Budgets based on what you actually spend: your average over up to three full months, rounded up to the next £10. */
export function suggestBudgets(db: Tables): { category: string; monthly_limit: number; average: number }[] {
  const m0 = monthStart(today())
  const first = db.transactions.reduce((a, t) => (t.date < a ? t.date : a), today())
  const months = Math.max(1, Math.min(3, Math.round(daysBetween(monthStart(first), m0) / 30.4)))
  const have = new Set(db.budgets.map(b => b.category))
  return byCategory(db.transactions, addMonths(m0, -months), addDays(m0, -1))
    .filter(c => FLEXIBLE.has(c.category) && !have.has(c.category))
    .map(c => ({ category: c.category, average: round2(c.total / months), monthly_limit: Math.ceil(c.total / months / 10) * 10 }))
    .filter(c => c.average >= 20)
    .slice(0, 6)
}

// ---------------------------------------------------------------- drill-down

export interface MonthPoint { key: string; label: string; from: string; to: string; spend: number; received: number; count: number }

/** Money out (and in; `net` takes shares paid back off the money out) per month for the matching transactions, oldest first, ending with this month. */
export function monthlySeries(txns: Txn[], match: (t: Txn) => boolean, months = 12, net = false): MonthPoint[] {
  const m0 = monthStart(today())
  const out: MonthPoint[] = []
  for (let i = months - 1; i >= 0; i--) {
    const from = addMonths(m0, -i), to = addDays(addMonths(from, 1), -1)
    const list = txns.filter(t => t.date >= from && t.date <= to && match(t))
    out.push({
      key: from, label: fmtDate(from, { month: 'short' }), from, to, count: list.length,
      spend: round2(-sum(list.filter(t => t.amount < 0 || (net && isShare(t))).map(t => t.amount))), received: round2(sum(list.filter(t => t.amount > 0).map(t => t.amount))),
    })
  }
  return out
}

/** Average of the complete months that have any activity, so a new shop isn't diluted by months before you found it. */
export function averageOf(series: MonthPoint[]) {
  const done = series.slice(0, -1)
  const firstActive = done.findIndex(p => p.count > 0)
  const span = firstActive < 0 ? [] : done.slice(firstActive)
  return span.length ? round2(sum(span.map(p => p.spend)) / span.length) : 0
}

export const inCategory = (category: string) => (t: Txn) => isCost(t) && (t.category || 'Other') === category
export const atMerchant = (key: string) => (t: Txn) => merchantKey(t.description) === key

export function topMerchants(txns: Txn[], match: (t: Txn) => boolean, since: string, n = 8) {
  const m = new Map<string, { key: string; name: string; total: number; count: number }>()
  for (const t of txns) {
    if (t.date < since || t.amount >= 0 || !match(t)) continue
    const key = merchantKey(t.description)
    const cur = m.get(key) ?? { key, name: merchantName(t.description), total: 0, count: 0 }
    m.set(key, { ...cur, total: round2(cur.total - t.amount), count: cur.count + 1 })
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, n)
}

// ---------------------------------------------------------------- balance history

export interface BalancePoint { date: string; label: string; total: number; [accountId: string]: number | string }

/**
 * Balances worked out backwards from today's balance: the balance at the end of a day is today's balance minus
 * everything that happened after it. Before an account's history begins it is shown flat, and an estimated account
 * (Chase) is flat before the day it was first matched to the bank's app, since nothing is known before that.
 */
export function balanceHistory(accounts: Account[], txns: Txn[], monthsBack = 12): { points: BalancePoint[]; lateStarts: { account: Account; from: string }[] } {
  const t = today()
  const byAcc = new Map<string, Txn[]>()
  for (const x of txns) byAcc.set(x.account_id, [...(byAcc.get(x.account_id) ?? []), x])
  const known = new Map<string, string>()
  for (const a of accounts) {
    const list = byAcc.get(a.id) ?? []
    const first = isEstimated(a)
      ? list.filter(x => x.source === 'adjustment').reduce<string | null>((m, x) => (!m || x.date < m ? x.date : m), null)
      : list.reduce<string | null>((m, x) => (!m || x.date < m ? x.date : m), null)
    if (first) known.set(a.id, first)
  }
  const earliest = [...known.values()].reduce((m, d) => (d < m ? d : m), t)
  const start = [earliest, addMonths(monthStart(t), -monthsBack)].reduce((a, b) => (a > b ? a : b))
  const weekly = daysBetween(start, t) <= 100
  const dates: string[] = []
  for (let d = weekly ? addDays(weekStart(start), 6) : addDays(addMonths(monthStart(start), 1), -1); d < t; d = weekly ? addDays(d, 7) : addDays(addMonths(monthStart(d), 2), -1)) dates.push(d)
  dates.push(t)
  const at = (a: Account, d: string) => {
    const from = known.get(a.id)
    const day = isEstimated(a) && from && d < from ? from : d
    return round2(a.balance - sum((byAcc.get(a.id) ?? []).filter(x => x.date > day).map(x => x.amount)))
  }
  const points = dates.map(d => {
    const p: BalancePoint = { date: d, label: d === t ? 'Today' : fmtDate(d, weekly ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' }), total: 0 }
    for (const a of accounts) p[a.id] = at(a, d)
    p.total = round2(sum(accounts.map(a => p[a.id] as number)))
    return p
  })
  const lateStarts = accounts.filter(a => known.has(a.id) && known.get(a.id)! > start).map(a => ({ account: a, from: known.get(a.id)! }))
  return { points, lateStarts }
}
