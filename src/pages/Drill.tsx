import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bars } from '../components/charts'
import { Back, CategorySelect, CatIcon, Empty, Progress } from '../components/ui'
import { merchantName, NON_SPEND } from '../lib/categories'
import { useStore } from '../lib/store'
import { atMerchant, averageOf, budgetStatuses, inCategory, monthlySeries, topMerchants } from '../lib/tracking'
import { addMonths, daysBetween, money, money0, monthStart, round2, sum, today } from '../lib/util'
import { BudgetModal } from './Savings'
import { TxnList } from './Transactions'

const SERIES = [{ key: 'spend', name: 'Spent', color: 'var(--series-1)' }]

/** This month is unfinished, so judge it by where it's heading, not by the total so far. */
function onPace(now: number, avg: number) {
  const t = today(), m0 = monthStart(t)
  const day = daysBetween(m0, t) + 1, inMonth = daysBetween(m0, addMonths(m0, 1))
  const pace = day >= 7 ? round2((now / day) * inMonth) : null
  const tone = pace === null || !avg ? '' : pace > avg * 1.1 ? 'bad' : pace < avg * 0.9 ? 'good' : ''
  return { label: pace === null ? 'Too early to tell' : money0(pace), tone }
}

export function CategoryDetail() {
  const { name: category = '' } = useParams() // the router has already decoded it
  const { db } = useStore()
  const navigate = useNavigate()
  const [budgetOpen, setBudgetOpen] = useState(false)
  const match = useMemo(() => inCategory(category), [category])
  const series = useMemo(() => monthlySeries(db.transactions, match, 12, true), [db.transactions, match])
  const avg = averageOf(series), now = series[series.length - 1].spend
  const shops = useMemo(() => topMerchants(db.transactions, match, addMonths(monthStart(today()), -11)), [db.transactions, match])
  const txns = useMemo(() => db.transactions.filter(t => (t.category || 'Other') === category), [db.transactions, category])
  const budget = db.budgets.find(b => b.category === category)
  const status = budgetStatuses(db).find(s => s.budget.category === category)
  const cmp = onPace(now, avg)
  const spending = !NON_SPEND.has(category) && category !== 'Income'

  return (
    <div className="page">
      <Back fallback="/activity">Back</Back>
      <div className="topbar" style={{ justifyContent: 'flex-start' }}><CatIcon category={category} /><h1>{category}</h1></div>
      {!spending && <div className="card"><p className="muted">{category === 'Income' ? 'Money coming in, so there is no spending or budget to show.' : 'Money moving between your own accounts. It never counts as spending or income.'}</p></div>}
      {spending && <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div className="trio">
          <div><span>This month so far</span><b>{money0(now)}</b></div>
          <div><span>On pace for</span><b className={cmp.tone}>{cmp.label}</b></div>
          <div><span>Usual month</span><b>{money0(avg)}</b></div>
        </div>
        <Bars data={series} series={SERIES} selected={series.length - 1} />
      </div>}

      {spending && <div className="card">
        <div className="card-head"><h2>Budget</h2><button onClick={() => setBudgetOpen(true)}>{budget ? 'Edit' : 'Set a budget'}</button></div>
        {status ? (
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="barlist-row"><span>{money0(status.spent)} of {money0(status.budget.monthly_limit)}</span>
              <span className={`state ${status.state}`}>{status.state === 'over' ? `${money0(-status.left)} over` : status.state === 'pace' ? 'On pace to go over' : `${money0(status.left)} left`}</span></div>
            <Progress value={status.spent} max={status.budget.monthly_limit} over={status.state === 'over'} warn={status.state === 'pace'} marker={status.monthDone} />
            <small className="muted">At this pace you'll spend about {money0(status.projected)} this month. The line shows where an even pace would be today.</small>
          </div>
        ) : <p className="muted">No limit set. {avg > 0 && `Your average of ${money0(avg)} suggests about ${money0(Math.ceil(avg / 10) * 10)}.`}</p>}
      </div>}

      {shops.length > 0 && (
        <div className="card">
          <h2>Where, over the last 12 months</h2>
          <ul className="list">{shops.map(s => (
            <li key={s.key} className="click" onClick={() => navigate(`/activity/shop/${encodeURIComponent(s.key)}`)}>
              <div className="row-main"><b>{s.name}</b><small>{s.count} payment{s.count === 1 ? '' : 's'}</small></div>
              <span className="num">{money(s.total)}</span><span className="row-chev">›</span>
            </li>
          ))}</ul>
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Every payment</h2><span className="muted">{txns.length}</span></div>
        <TxnList txns={txns} empty="Nothing in this category yet" />
      </div>
      {budgetOpen && <BudgetModal item={budget ?? null} category={category} suggested={avg ? Math.ceil(avg / 10) * 10 : undefined} onClose={() => setBudgetOpen(false)} />}
    </div>
  )
}

export function MerchantDetail() {
  const { key: shop = '' } = useParams()
  const { db, save, toast } = useStore()
  const navigate = useNavigate()
  const match = useMemo(() => atMerchant(shop), [shop])
  const txns = useMemo(() => db.transactions.filter(match), [db.transactions, match])
  const series = useMemo(() => monthlySeries(db.transactions, match), [db.transactions, match])
  if (!txns.length) return <div className="page"><Back fallback="/activity">Back</Back><Empty title="No payments found for this shop" /></div>

  const name = merchantName(txns[0].description)
  const counts = new Map<string, number>()
  for (const t of txns) counts.set(t.category || 'Other', (counts.get(t.category || 'Other') ?? 0) + 1)
  const category = [...counts].sort((a, b) => b[1] - a[1])[0][0]
  const year = round2(sum(series.map(p => p.spend)))
  const refunds = round2(sum(series.map(p => p.received)))
  const outs = txns.filter(t => t.amount < 0).map(t => -t.amount).sort((a, b) => a - b)
  const typical = outs.length ? outs[Math.floor(outs.length / 2)] : 0
  const avg = averageOf(series)

  const recategorise = async (next: string) => {
    if (!next || next === category) return
    await save('transactions', txns.map(t => ({ ...t, category: next })))
    toast(`All ${txns.length} ${name} payments are now ${next}. New ones will follow.`)
  }

  return (
    <div className="page">
      <Back fallback="/activity">Back</Back>
      <div className="topbar" style={{ justifyContent: 'flex-start' }}><CatIcon category={category} /><h1>{name}</h1></div>
      <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div className="trio">
          <div><span>Last 12 months</span><b>{money0(year)}</b></div>
          <div><span>A month, on average</span><b>{money0(avg)}</b></div>
          <div><span>Typical payment</span><b>{money(typical)}</b></div>
        </div>
        <Bars data={series} series={SERIES} selected={series.length - 1} />
        {refunds > 0 && <p className="muted">Plus {money(refunds)} back from {name} (refunds or transfers) in the same period.</p>}
      </div>
      <div className="card" style={{ display: 'grid', gap: 10 }}>
        <div className="card-head" style={{ marginBottom: 0 }}><h2>Category</h2><button className="link" onClick={() => navigate(`/activity/category/${encodeURIComponent(category)}`)}>See all {category} ›</button></div>
        <CategorySelect value={category} onChange={recategorise} />
        <small className="muted">Changing it moves all {txns.length} payments here, and future ones follow.</small>
      </div>
      <div className="card">
        <div className="card-head"><h2>Every payment</h2><span className="muted">{txns.length}</span></div>
        <TxnList txns={txns} />
      </div>
    </div>
  )
}
