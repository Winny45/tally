import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bars } from '../components/charts'
import { BarList, Chips, Empty, Page } from '../components/ui'
import { byCategory, incomeIn, spendIn } from '../lib/analytics'
import { merchantName } from '../lib/categories'
import { useStore } from '../lib/store'
import type { Txn } from '../lib/types'
import { addDays, addMonths, fmtDate, money0, monthStart, round2, today, weekStart } from '../lib/util'
import { TxnList, TxnModal } from './Transactions'

type G = 'week' | 'month' | 'year'
interface Span { from: string; to: string; label: string }

function periodFor(g: G, offset: number): Span & { parts: Span[] } {
  const t = today()
  if (g === 'week') {
    const from = addDays(weekStart(t), 7 * offset), to = addDays(from, 6)
    const parts = Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i); return { from: d, to: d, label: fmtDate(d, { weekday: 'short' }) } })
    return { from, to, label: offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `${fmtDate(from)} – ${fmtDate(to)}`, parts }
  }
  if (g === 'month') {
    const from = addMonths(monthStart(t), offset), to = addDays(addMonths(from, 1), -1)
    const parts: Span[] = []
    for (let d = from; d <= to; d = addDays(d, 1)) parts.push({ from: d, to: d, label: String(Number(d.slice(8))) })
    return { from, to, label: fmtDate(from, { month: 'long', year: 'numeric' }), parts }
  }
  const y = Number(t.slice(0, 4)) + offset
  const parts = Array.from({ length: 12 }, (_, i) => { const from = addMonths(`${y}-01-01`, i); return { from, to: addDays(addMonths(from, 1), -1), label: fmtDate(from, { month: 'short' }) } })
  return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), parts }
}

const UNIT: Record<G, string> = { week: 'day', month: 'day', year: 'month' }

export default function Activity() {
  const { db } = useStore()
  const navigate = useNavigate()
  const [g, setG] = useState<G>('month')
  const [offset, setOffset] = useState(0)
  const [part, setPart] = useState<number | null>(null)
  const [account, setAccount] = useState('all')
  const [search, setSearch] = useState<string | null>(null)
  const [allCats, setAllCats] = useState(false)
  const [adding, setAdding] = useState(false)

  const p = useMemo(() => periodFor(g, offset), [g, offset])
  const chosen = part !== null ? p.parts[part] : null
  const span: Span = chosen ?? p
  const txns = useMemo(() => db.transactions.filter(t => account === 'all' || t.account_id === account), [db.transactions, account])
  const chart = useMemo(() => p.parts.map(x => ({ label: x.label, spend: round2(spendIn(txns, x.from, x.to)) })), [p, txns])
  const moneyIn = incomeIn(txns, span.from, span.to), moneyOut = spendIn(txns, span.from, span.to)
  const cats = useMemo(() => byCategory(txns, span.from, span.to), [txns, span.from, span.to])
  const list = useMemo(() => {
    const needle = search?.trim().toLowerCase()
    return txns.filter((t: Txn) => t.date >= span.from && t.date <= span.to
      && (!needle || merchantName(t.description).toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle) || t.notes.toLowerCase().includes(needle) || t.category.toLowerCase().includes(needle)))
  }, [txns, span.from, span.to, search])

  const move = (d: number) => { setOffset(o => Math.min(0, o + d)); setPart(null) }
  const accounts: [string, string][] = [['all', 'All accounts'], ...db.accounts.map(a => [a.id, a.name] as [string, string])]

  return (
    <Page title="Activity" actions={<>
      <button className="icon-btn" aria-label="Search" onClick={() => setSearch(search === null ? '' : null)}>🔍</button>
      <button className="primary" disabled={!db.accounts.length} onClick={() => setAdding(true)}>+ Add</button>
    </>}>
      {search !== null && <input type="search" autoFocus placeholder="Search shops, notes or categories" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search" />}
      <Chips<G> label="Period" value={g} onChange={v => { setG(v); setOffset(0); setPart(null) }} options={[['week', 'Week'], ['month', 'Month'], ['year', 'Year']]} />
      {db.accounts.length > 1 && <Chips label="Account" value={account} onChange={setAccount} options={accounts} />}

      <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div className="period">
          <button aria-label="Earlier" onClick={() => move(-1)}>‹</button>
          <strong>{chosen ? `${chosen.label}${g === 'year' ? ` ${p.label}` : g === 'month' ? ` ${fmtDate(p.from, { month: 'short' })}` : ''}` : p.label}</strong>
          <button aria-label="Later" disabled={offset === 0} onClick={() => move(1)}>›</button>
        </div>
        <div className="trio">
          <div><span>Money in</span><b className="good">{money0(moneyIn)}</b></div>
          <div><span>Money out</span><b>{money0(moneyOut)}</b></div>
          <div><span>{offset === 0 && !chosen ? 'Net so far' : 'Net'}</span><b className={moneyIn - moneyOut >= 0 ? 'good' : ''}>{moneyIn - moneyOut >= 0 ? '+' : '−'}{money0(Math.abs(moneyIn - moneyOut))}</b></div>
        </div>
        <Bars data={chart} series={[{ key: 'spend', name: 'Spent', color: 'var(--series-1)' }]} selected={part ?? undefined} onSelect={i => setPart(part === i ? null : i)} />
        <p className="muted" style={{ fontSize: '0.85rem', marginTop: -6 }}>
          {chosen ? <>Showing one {UNIT[g]}. <button className="link" onClick={() => setPart(null)}>Show all of {p.label}</button></> : `Tap a bar to see one ${UNIT[g]}.`}
        </p>
      </div>

      <div className="card">
        <div className="card-head"><h2>Where it went</h2>{cats.length > 6 && <button className="link" onClick={() => setAllCats(!allCats)}>{allCats ? 'Fewer' : `All ${cats.length}`}</button>}</div>
        {cats.length
          ? <BarList icons onPick={c => navigate(`/activity/category/${encodeURIComponent(c)}`)} rows={(allCats ? cats : cats.slice(0, 6)).map(c => ({ label: c.category, value: c.total, sub: moneyOut ? `${Math.round((c.total / moneyOut) * 100)}%` : undefined }))} />
          : <Empty title="No spending here" emoji="🌱" />}
        {cats.length > 0 && <p className="muted" style={{ fontSize: '0.85rem', marginTop: 10 }}>Tap a category to see its trend and every payment.</p>}
      </div>

      <div className="card">
        <div className="card-head"><h2>Payments</h2><span className="muted">{list.length}</span></div>
        <TxnList txns={list} empty={search ? 'Nothing matches that search' : 'No payments in this period'} />
      </div>
      {adding && <TxnModal txn={null} onClose={() => setAdding(false)} />}
    </Page>
  )
}
