import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CategorySelect, CatIcon, Empty, Field, Modal, num } from '../components/ui'
import { categorise, merchantKey, merchantName } from '../lib/categories'
import { OWN_SOURCES } from '../lib/estimated'
import { useStore } from '../lib/store'
import type { Txn } from '../lib/types'
import { fmtDate, fmtDay, money, round2, sum, today, uid } from '../lib/util'

export function TxnRow({ t, onClick, showDate }: { t: Txn; onClick?(): void; showDate?: boolean }) {
  const { db } = useStore()
  const acc = db.accounts.find(a => a.id === t.account_id)
  const hasReceipt = db.receipts.some(r => r.transaction_id === t.id)
  return (
    <li className={onClick ? 'click' : ''} onClick={onClick}>
      <CatIcon category={t.category || 'Other'} />
      <div className="row-main">
        <b>{OWN_SOURCES.has(t.source) ? t.description : merchantName(t.description)}</b>
        <small>{showDate && `${fmtDate(t.date)} · `}{t.category || 'Uncategorised'}{acc && ` · ${acc.name}`}{hasReceipt && ' · 🧾 receipt'}</small>
      </div>
      <span className={`num ${t.amount > 0 ? 'good' : ''}`}>{t.amount > 0 ? '+' : ''}{money(t.amount)}</span>
    </li>
  )
}

export function TxnModal({ txn, onClose }: { txn: Txn | null; onClose(): void }) {
  const { db, save, saveTxn, deleteTxn, toast } = useStore()
  const navigate = useNavigate()
  const [applyAll, setApplyAll] = useState(true)
  const [f, setF] = useState(() => ({
    description: txn?.description ?? '', amount: txn ? String(Math.abs(txn.amount)) : '', out: txn ? txn.amount < 0 : true,
    date: txn?.date ?? today(), account_id: txn?.account_id ?? db.accounts[0]?.id ?? '', category: txn?.category ?? '', notes: txn?.notes ?? '',
  }))
  const set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }))
  const valid = f.description.trim() && num(f.amount) > 0 && f.account_id
  const submit = async () => {
    const amount = round2(num(f.amount) * (f.out ? -1 : 1))
    await saveTxn({
      id: txn?.id ?? uid(), source: txn?.source ?? 'manual', external_id: txn?.external_id ?? null,
      description: f.description.trim(), amount, date: f.date, account_id: f.account_id, notes: f.notes,
      category: f.category || categorise(f.description, amount),
    }, txn ?? undefined)
    if (changedCategory && applyAll && siblings.length) {
      await save('transactions', siblings.map(t => ({ ...t, category: f.category })))
      toast(`${siblings.length + 1} ${merchantName(txn!.description)} transactions are now ${f.category}`)
    }
    onClose()
  }
  const receipt = txn && db.receipts.find(r => r.transaction_id === txn.id)
  // Changing a category teaches the app: the same merchant's other transactions follow, and so do future ones.
  const changedCategory = !!txn && !!f.category && f.category !== txn.category
  const siblings = useMemo(() => {
    if (!txn) return []
    const key = merchantKey(txn.description)
    return db.transactions.filter(t => t.id !== txn.id && t.category !== f.category && merchantKey(t.description) === key)
  }, [db.transactions, txn, f.category])
  return (
    <Modal title={txn ? 'Edit transaction' : 'Add transaction'} onClose={onClose}
      footer={<>
        {txn && <button className="danger" onClick={async () => { await deleteTxn(txn); onClose() }}>Delete</button>}
        <button className="primary" disabled={!valid} onClick={submit}>Save</button>
      </>}>
      <div className="form">
        <Field label="Description" hint={txn && merchantName(txn.description) !== txn.description ? `Shown as "${merchantName(txn.description)}"` : undefined}>
          <input value={f.description} onChange={e => set({ description: e.target.value })} autoFocus={!txn} /></Field>
        <div className="form-row">
          <Field label="Amount (£)"><input inputMode="decimal" value={f.amount} onChange={e => set({ amount: e.target.value })} /></Field>
          <Field label="Direction"><select value={f.out ? 'out' : 'in'} onChange={e => set({ out: e.target.value === 'out' })}><option value="out">Money out</option><option value="in">Money in</option></select></Field>
        </div>
        <div className="form-row">
          <Field label="Date"><input type="date" value={f.date} onChange={e => set({ date: e.target.value })} /></Field>
          <Field label="Account"><select value={f.account_id} onChange={e => set({ account_id: e.target.value })}>{db.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
        <Field label="Category"><CategorySelect value={f.category} onChange={category => set({ category })} all="Choose automatically" /></Field>
        {changedCategory && siblings.length > 0 && (
          <label className="check"><input type="checkbox" checked={applyAll} onChange={e => setApplyAll(e.target.checked)} />
            Do the same for {siblings.length} other {merchantName(txn!.description)} transaction{siblings.length === 1 ? '' : 's'}, and future ones</label>
        )}
        <Field label="Notes"><input value={f.notes} onChange={e => set({ notes: e.target.value })} /></Field>
        {receipt && <p className="muted">🧾 Receipt attached: {receipt.merchant}, {money(receipt.total)}</p>}
        {txn && !OWN_SOURCES.has(txn.source) && (
          <button className="link" style={{ justifySelf: 'start' }} onClick={() => { onClose(); navigate(`/activity/shop/${encodeURIComponent(merchantKey(txn.description))}`) }}>
            See every {merchantName(txn.description)} payment ›
          </button>
        )}
      </div>
    </Modal>
  )
}

/** Transactions grouped by day, newest first, tap one to edit; shows more on request. */
export function TxnList({ txns, empty = 'No transactions here', pageSize = 80 }: { txns: Txn[]; empty?: string; pageSize?: number }) {
  const [limit, setLimit] = useState(pageSize)
  const [editing, setEditing] = useState<Txn | null>(null)
  const sorted = useMemo(() => [...txns].sort((a, b) => b.date.localeCompare(a.date)), [txns])
  const days = useMemo(() => {
    const m = new Map<string, Txn[]>()
    for (const t of sorted.slice(0, limit)) m.set(t.date, [...(m.get(t.date) ?? []), t])
    return [...m]
  }, [sorted, limit])
  if (!sorted.length) return <Empty title={empty} emoji="🔍" />
  return (
    <>
      {days.map(([date, list]) => (
        <div key={date}>
          <div className="day-head"><span>{fmtDay(date)}</span><span className="num">{money(sum(list.map(t => t.amount)))}</span></div>
          <ul className="list">{list.map(t => <TxnRow key={t.id} t={t} onClick={() => setEditing(t)} />)}</ul>
        </div>
      ))}
      {sorted.length > limit && <button style={{ marginTop: 12, width: '100%' }} onClick={() => setLimit(limit + 200)}>Show more ({sorted.length - limit} left)</button>}
      {editing && <TxnModal txn={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
