import { useMemo, useState } from 'react'
import { CategorySelect, CatIcon, Chips, Empty, Field, Modal, num } from '../components/ui'
import { detectRecurring, monthlyCost, nextDue, paySchedule } from '../lib/analytics'
import { useStore } from '../lib/store'
import type { Frequency, Recurring, RecurringKind } from '../lib/types'
import { daysBetween, fmtDay, money, money0, sum, today, uid } from '../lib/util'

const KINDS: [RecurringKind, string][] = [['subscription', 'Subscriptions'], ['bill', 'Bills & utilities'], ['essential', 'Other must-buys'], ['income', 'Income']]
const FREQS: [Frequency, string][] = [['weekly', 'Weekly'], ['fortnightly', 'Every 2 weeks'], ['four-weekly', 'Every 4 weeks'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']]

function RecurringModal({ item, onClose }: { item: Partial<Recurring>; onClose(): void }) {
  const { save, remove } = useStore()
  const [f, setF] = useState(() => ({
    name: item.name ?? '', amount: String(item.amount ?? ''), kind: item.kind ?? 'subscription' as RecurringKind, category: item.category ?? 'Subscriptions',
    frequency: item.frequency ?? 'monthly' as Frequency, next_due: item.next_due ?? today(), active: item.active ?? true,
  }))
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }))
  return (
    <Modal title={item.id ? 'Edit' : 'Add recurring payment'} onClose={onClose}
      footer={<>
        {item.id && <button className="danger" onClick={async () => { await remove('recurring', item.id!); onClose() }}>Delete</button>}
        <button className="primary" disabled={!f.name.trim() || num(f.amount) <= 0}
          onClick={async () => { await save('recurring', { ...f, id: item.id ?? uid(), name: f.name.trim(), amount: num(f.amount) }); onClose() }}>Save</button>
      </>}>
      <div className="form">
        <Field label="Name"><input value={f.name} onChange={e => set({ name: e.target.value })} autoFocus={!item.id} /></Field>
        <div className="form-row">
          <Field label="Amount (£)"><input inputMode="decimal" value={f.amount} onChange={e => set({ amount: e.target.value })} /></Field>
          <Field label="How often"><select value={f.frequency} onChange={e => set({ frequency: e.target.value as Frequency })}>{FREQS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <div className="form-row">
          <Field label="Type"><select value={f.kind} onChange={e => set({ kind: e.target.value as RecurringKind })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Category"><CategorySelect value={f.category} onChange={category => set({ category })} /></Field>
        </div>
        <Field label="Next due"><input type="date" value={f.next_due} onChange={e => set({ next_due: e.target.value })} /></Field>
        <label className="check"><input type="checkbox" checked={f.active} onChange={e => set({ active: e.target.checked })} />Active (untick if cancelled)</label>
      </div>
    </Modal>
  )
}

export function BillsSection() {
  const { db, save } = useStore()
  const [kind, setKind] = useState<RecurringKind>('subscription')
  const [editing, setEditing] = useState<Partial<Recurring> | null>(null)
  const out = db.recurring.filter(r => r.active && r.kind !== 'income')
  const monthly = sum(out.map(monthlyCost))
  const found = useMemo(() => detectRecurring(db), [db])
  const schedule = paySchedule(db.recurring, today(), 400)
  const rows = db.recurring.filter(r => r.kind === kind).map(r => ({ r, due: r.kind === 'income' && r.active ? schedule.find(p => p.r.id === r.id)?.date ?? '' : nextDue(r) })).sort((a, b) => a.due.localeCompare(b.due))
  const dueSoon = out.map(r => ({ r, due: nextDue(r) })).filter(x => daysBetween(today(), x.due) <= 30)

  const paydays = schedule.slice(0, 5)

  return (
    <>
      {paydays.length > 0 && (
        <div className="card">
          <h2>Upcoming paydays</h2>
          <ul className="list">{paydays.map(({ r, date }) => {
            const days = daysBetween(today(), date)
            return (
              <li key={r.id + date} className="click" onClick={() => setEditing(r)}>
                <CatIcon category="Income" />
                <div className="row-main"><b>{fmtDay(date)}</b><small>{r.name}{days > 0 && ` · in ${days} day${days === 1 ? '' : 's'}`}</small></div>
                <span className="num good">≈ {money0(r.amount)}</span>
              </li>
            )
          })}</ul>
          <p className="muted" style={{ fontSize: '0.85rem', marginTop: 10 }}>Monthly pay due on a weekend is shown on the Friday before. Tap one to change the day or amount. If your pay is going to change, add the new amount as income with the same name and its first date.</p>
        </div>
      )}
      <div className="card">
        <div className="card-head"><div><h2>Regular payments</h2><small className="muted">{out.length} tracked · {money0(monthly * 12)} a year</small></div>
          <button onClick={() => setEditing({ kind })}>+ Add</button></div>
        <div className="trio">
          <div><span>Each month</span><b>{money0(monthly)}</b></div>
          <div><span>Subscriptions</span><b>{money0(sum(out.filter(r => r.kind === 'subscription').map(monthlyCost)))}</b></div>
          <div><span>Next 30 days</span><b>{money0(sum(dueSoon.map(x => x.r.amount)))}</b></div>
        </div>
      </div>
      {found.length > 0 && (
        <div className="card">
          <h2>Spotted in your transactions</h2>
          <p className="muted" style={{ marginBottom: 8 }}>These repeat on a regular schedule. Add the ones you want tracked.</p>
          <ul className="list">{found.slice(0, 8).map(d => (
            <li key={d.name}>
              <CatIcon category={d.category} />
              <div className="row-main"><b>{d.name}</b><small>{FREQS.find(f => f[0] === d.frequency)?.[1]} · {d.category}</small></div>
              <span className="num">{money(d.amount)}</span>
              <button onClick={() => save('recurring', { ...d, id: uid() })}>Track</button>
            </li>
          ))}</ul>
        </div>
      )}
      <div className="card">
        <div className="card-head"><Chips<RecurringKind> label="Type" value={kind} onChange={setKind} options={KINDS} /></div>
        {!rows.length ? <Empty title="Nothing here yet">Add one, or link a bank and regular payments will be suggested automatically.</Empty> : (
          <ul className="list">{rows.map(({ r, due }) => (
            <li key={r.id} className="click" onClick={() => setEditing(r)}>
              <CatIcon category={r.kind === 'income' ? 'Income' : r.category} />
              <div className="row-main">
                <b>{r.name}</b>
                <small>{!r.active ? 'Cancelled' : due ? `Next ${fmtDay(due)}` : 'Replaced by a newer amount'} · {FREQS.find(f => f[0] === r.frequency)?.[1]}{r.frequency !== 'monthly' && ` · ${money(monthlyCost(r))}/mo`}</small>
              </div>
              {!r.active && <span className="badge">Inactive</span>}
              <span className={`num ${r.kind === 'income' ? 'good' : ''}`}>{money(r.amount)}</span>
            </li>
          ))}</ul>
        )}
      </div>
      {editing && <RecurringModal item={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
