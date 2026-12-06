import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CatIcon, Empty, Field, Modal, num, Progress } from '../components/ui'
import { insights, netWorth } from '../lib/analytics'
import { demoData } from '../lib/demo'
import { useStore } from '../lib/store'
import { billsBefore, budgetStatuses, leftToSpend, suggestBudgets } from '../lib/tracking'
import type { Payday } from '../lib/tracking'
import type { Frequency, Txn } from '../lib/types'
import { addDays, fmtDay, money, money0, today, uid } from '../lib/util'
import { TxnModal, TxnRow } from './Transactions'

const greeting = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
const FREQS: [Frequency, string][] = [['monthly', 'Monthly'], ['four-weekly', 'Every 4 weeks'], ['fortnightly', 'Every 2 weeks'], ['weekly', 'Weekly']]

/** Tells Tally when money next comes in; stored as a regular income so it also shows under Bills. */
function PaydayModal({ pay, onClose }: { pay: Payday; onClose(): void }) {
  const { save, remove } = useStore()
  const existing = pay.recurring
  const [f, setF] = useState({
    date: pay.source === 'month-end' ? '' : pay.date, amount: pay.amount ? String(pay.amount) : '',
    frequency: pay.frequency ?? 'monthly' as Frequency, name: pay.name ?? 'Pay',
  })
  const ok = f.date && num(f.amount) > 0
  return (
    <Modal title="When do you get paid?" onClose={onClose} footer={<>
      {existing && <button className="danger" onClick={async () => { await remove('recurring', existing.id); onClose() }}>No regular pay</button>}
      <button className="primary" disabled={!ok} onClick={async () => {
        await save('recurring', { id: existing?.id ?? uid(), name: f.name.trim() || 'Pay', amount: num(f.amount), kind: 'income', category: 'Income', frequency: f.frequency, next_due: f.date, active: true })
        onClose()
      }}>Save</button>
    </>}>
      <div className="form">
        <p className="muted">"Left to spend" runs until this date. {pay.source === 'detected' && `Tally guessed ${fmtDay(pay.date)} from ${pay.name}.`}</p>
        <div className="form-row">
          <Field label="Next pay day"><input type="date" value={f.date} min={addDays(today(), 1)} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="How often"><select value={f.frequency} onChange={e => setF({ ...f, frequency: e.target.value as Frequency })}>{FREQS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <div className="form-row">
          <Field label="Roughly how much (£)"><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        </div>
      </div>
    </Modal>
  )
}

export default function Home() {
  const { db, replaceAll, syncing, syncBanks, save, mode, toast } = useStore()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const [payModal, setPayModal] = useState(false)
  const [editing, setEditing] = useState<Txn | null>(null)
  const lts = useMemo(() => leftToSpend(db), [db])
  const budgets = useMemo(() => budgetStatuses(db), [db])
  const suggestions = useMemo(() => (db.budgets.length ? [] : suggestBudgets(db)), [db])
  const soon = useMemo(() => billsBefore(db, addDays(today(), 8)), [db])
  const recent = useMemo(() => [...db.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), [db.transactions])
  const tip = useMemo(() => insights(db).find(i => i.tone !== 'good'), [db])

  if (!db.accounts.length)
    return (
      <div className="page">
        <h1>Welcome to Tally</h1>
        <div className="card">
          <Empty title="Let's get your money in one place" emoji="👋">
            {mode === 'local' ? 'Add your accounts to start tracking, or load sample data to look around first.' : 'Link a bank or add an account to start tracking.'}
          </Empty>
          <div className="actions" style={{ justifyContent: 'center' }}>
            <Link to="/accounts"><button className="primary">Add an account</button></Link>
            {mode === 'local' && <button onClick={() => replaceAll(demoData())}>Load demo data</button>}
          </div>
        </div>
      </div>
    )

  const { pay } = lts
  const until = pay.source === 'month-end' ? 'until the end of the month' : `until payday, ${fmtDay(pay.date)}`
  const todayShare = lts.perDay > 0 ? Math.min(100, (lts.spentToday / lts.perDay) * 100) : 100
  const payLine = pay.source === 'set' ? `Payday is set to ${fmtDay(pay.date)}.`
    : pay.source === 'detected' ? `Payday guessed from ${pay.name}.` : 'No regular pay found, so this runs to the end of the month.'

  return (
    <div className="page">
      {db.accounts.some(a => a.source === 'demo') && (
        <div className="banner"><span>You're looking at <b>demo data</b>, not your real accounts.</span><Link to="/settings">Clear it in Settings</Link></div>
      )}
      <div className="topbar">
        <span className="hello">{greeting()} 👋</span>
        <div className="actions">
          <button onClick={() => syncBanks()} disabled={syncing}>{syncing ? 'Updating…' : 'Refresh'}</button>
          <button className="icon-btn" aria-label="Menu" onClick={() => setMenu(true)}>☰</button>
        </div>
      </div>

      <div className="card hero">
        <div>
          <div className="muted-light">Left to spend {until}</div>
          <div className={`left-big ${lts.left < 0 ? '' : ''}`}>{money0(lts.left)}</div>
          <div className="muted-light">
            {lts.left > 0 ? `About ${money0(lts.perDay)} a day for ${lts.days} day${lts.days === 1 ? '' : 's'}` : 'Your bills and card balance are more than the money in your current accounts.'}
          </div>
        </div>
        {lts.left > 0 && (
          <div style={{ display: 'grid', gap: 6 }}>
            <div className="muted-light" style={{ fontSize: '0.88rem' }}>Spent today: {money(lts.spentToday)} of {money0(lts.perDay)}</div>
            <div className="today-bar"><i style={{ width: `${todayShare}%` }} /></div>
          </div>
        )}
        <details>
          <summary>How is this worked out? ›</summary>
          <div className="breakdown">
            <div className="kv"><span>In your current accounts</span><b className="num">{money(lts.cash)}</b></div>
            <div className="kv"><span>Bills before payday ({lts.bills.length})</span><b className="num">−{money(lts.billsTotal)}</b></div>
            {lts.cardsOwed > 0 && <div className="kv"><span>Credit card to pay off</span><b className="num">−{money(lts.cardsOwed)}</b></div>}
            <div className="kv total"><span>Left to spend</span><b className="num">{money(lts.left)}</b></div>
            <p style={{ marginTop: 8, fontSize: '0.88rem' }}>{payLine} <button className="link" style={{ color: '#fff', textDecoration: 'underline' }} onClick={() => setPayModal(true)}>{pay.source === 'month-end' ? 'Set your payday' : 'Change'}</button></p>
          </div>
        </details>
      </div>

      <div className="grid cols-2">
        <div className="card">
          <div className="card-head"><h2>Budgets this month</h2><Link to="/plan/budgets">{db.budgets.length ? 'Manage' : 'All budgets'}</Link></div>
          {budgets.length ? (
            <ul className="barlist">{budgets.slice(0, 5).map(b => (
              <li key={b.budget.id} className="pick" onClick={() => navigate(`/activity/category/${encodeURIComponent(b.budget.category)}`)}>
                <CatIcon category={b.budget.category} small />
                <div className="barlist-row">
                  <span>{b.budget.category}</span>
                  <span className={`state ${b.state}`}>{b.state === 'over' ? `${money0(-b.left)} over` : b.state === 'pace' ? `${money0(b.left)} left · on pace to go over` : `${money0(b.left)} left`}</span>
                </div>
                <Progress value={b.spent} max={b.budget.monthly_limit} over={b.state === 'over'} warn={b.state === 'pace'} marker={b.monthDone} />
              </li>
            ))}</ul>
          ) : suggestions.length ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <p className="muted">Limits based on what you usually spend a month:</p>
              <ul className="barlist">{suggestions.map(sg => (
                <li key={sg.category}><CatIcon category={sg.category} small /><div className="barlist-row"><span>{sg.category}</span><span className="num">{money0(sg.monthly_limit)}</span></div><small className="muted">You average {money0(sg.average)}</small></li>
              ))}</ul>
              <button className="primary" onClick={async () => {
                await save('budgets', suggestions.map(sg => ({ id: uid(), category: sg.category, monthly_limit: sg.monthly_limit })))
                toast(`${suggestions.length} budgets set. Change them any time under Plan.`)
              }}>Use these budgets</button>
            </div>
          ) : <Empty title="No budgets yet" emoji="🎯">Once there's a month of spending, Tally will suggest limits.</Empty>}
        </div>

        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card">
            <div className="card-head"><h2>Coming up this week</h2><Link to="/plan/bills">Bills</Link></div>
            {soon.length || pay.date <= addDays(today(), 7) ? (
              <ul className="list">
                {pay.source !== 'month-end' && pay.date <= addDays(today(), 7) && (
                  <li><CatIcon category="Income" /><div className="row-main"><b>{pay.name}</b><small>{fmtDay(pay.date)}</small></div><span className="num good">+{money0(pay.amount ?? 0)}</span></li>
                )}
                {soon.map(({ r, due }) => (
                  <li key={r.id + due}><CatIcon category={r.category} /><div className="row-main"><b>{r.name}</b><small>{fmtDay(due)}</small></div><span className="num">−{money(r.amount)}</span></li>
                ))}
              </ul>
            ) : <Empty title="Nothing due this week" emoji="😌">{db.recurring.length ? '' : 'Track your regular payments under Plan › Bills to see them here.'}</Empty>}
          </div>
          {tip && (
            <div className={`insight ${tip.tone}`}><span className="emoji" aria-hidden="true">{tip.tone === 'warn' ? '👀' : '💡'}</span><b>{tip.title}</b><p>{tip.detail} <Link to="/plan/budgets">More ideas</Link></p></div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Latest</h2><Link to="/activity">All activity</Link></div>
        {recent.length ? <ul className="list">{recent.map(t => <TxnRow key={t.id} t={t} showDate onClick={() => setEditing(t)} />)}</ul> : <Empty title="No transactions yet" />}
      </div>

      <Link to="/accounts" className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'inherit', textDecoration: 'none' }}>
        <div className="stat"><span className="stat-label">Net worth</span><strong className="num">{money(netWorth(db.accounts))}</strong></div>
        <span className="row-chev">›</span>
      </Link>

      {menu && (
        <Modal title="Menu" onClose={() => setMenu(false)}>
          <nav className="menu-list" onClick={() => setMenu(false)}>
            <Link to="/receipts">🧾 Receipts</Link>
            <Link to="/settings">⚙️ Settings</Link>
            <a href="#/" onClick={e => { e.preventDefault(); void syncBanks() }}>🔄 Refresh banks</a>
          </nav>
        </Modal>
      )}
      {payModal && <PaydayModal pay={pay} onClose={() => setPayModal(false)} />}
      {editing && <TxnModal txn={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
