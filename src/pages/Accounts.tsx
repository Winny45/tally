import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Lines } from '../components/charts'
import type { Series } from '../components/charts'
import { Back, BankDot, Chips, Empty, Field, isAmount, Modal, num, Page } from '../components/ui'
import { cashAvailable, netWorth } from '../lib/analytics'
import { bank } from '../lib/backend'
import type { BankConnection } from '../lib/backend'
import { importCsv } from '../lib/csv'
import { absorb, correction, estimatedBalance, importTfl, isEstimated, mirroredAsTransfers, newMirrors, withTxns } from '../lib/estimated'
import { demoData } from '../lib/demo'
import { useStore } from '../lib/store'
import { balanceHistory } from '../lib/tracking'
import type { Account, AccountType, Tables, Txn } from '../lib/types'
import { fmtDate, money, money0, round2, sum, uid } from '../lib/util'
import { TxnList } from './Transactions'

const TYPES: [AccountType, string][] = [['current', 'Current account'], ['savings', 'Savings'], ['credit', 'Credit card'], ['investment', 'Investments'], ['cash', 'Cash']]
const ago = (isoTime: string | null) => {
  if (!isoTime) return 'never updated'
  const mins = Math.round((Date.now() - Date.parse(isoTime)) / 60000)
  return mins < 2 ? 'updated just now' : mins < 60 ? `updated ${mins} min ago` : mins < 1440 ? `updated ${Math.round(mins / 60)} h ago` : `updated ${Math.round(mins / 1440)} d ago`
}

function AccountModal({ account, onClose }: { account: Account | null; onClose(): void }) {
  const { db, save, remove } = useStore()
  const [f, setF] = useState(() => ({ name: account?.name ?? '', institution: account?.institution ?? '', type: account?.type ?? 'current' as AccountType, balance: String(account?.balance ?? '') }))
  const [confirm, setConfirm] = useState(false)
  const linked = account?.source === 'bank'
  const estimated = isEstimated(account ?? undefined)
  const count = account ? db.transactions.filter(t => t.account_id === account.id).length : 0
  const submit = async () => {
    await save('accounts', {
      id: account?.id ?? uid(), source: account?.source ?? 'manual', external_id: account?.external_id ?? null,
      connection_id: account?.connection_id ?? null, last_synced: account?.last_synced ?? null,
      name: f.name.trim(), institution: f.institution.trim(), type: f.type, balance: num(f.balance),
    })
    onClose()
  }
  return (
    <Modal title={account ? 'Edit account' : 'Add account'} onClose={onClose}
      footer={<>
        {account && (confirm
          ? <button className="danger" onClick={async () => { await remove('accounts', account.id); onClose() }}>Yes, remove it and its {count} transaction{count === 1 ? "" : "s"}</button>
          : <button className="danger" onClick={() => setConfirm(true)}>Remove account</button>)}
        <button className="primary" disabled={!f.name.trim() || (f.balance.trim() !== '' && !isAmount(f.balance))} onClick={submit}>Save</button>
      </>}>
      <div className="form">
        <Field label="Name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Vanguard ISA" autoFocus={!account} /></Field>
        <div className="form-row">
          <Field label="Provider"><input value={f.institution} onChange={e => setF({ ...f, institution: e.target.value })} placeholder="e.g. Vanguard" /></Field>
          <Field label="Type"><select value={f.type} onChange={e => setF({ ...f, type: e.target.value as AccountType })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        </div>
        <Field label="Current balance (£)" hint={!linked && !estimated && f.balance.trim() !== '' && !isAmount(f.balance) ? "That isn't an amount Tally can read." : linked ? 'Kept up to date by your bank.' : estimated ? 'Worked out from your other accounts. Use "Set actual balance" to correct it.' : 'Use a negative number for money owed, such as a credit card balance.'}>
          <input inputMode="decimal" value={f.balance} disabled={linked || estimated} onChange={e => setF({ ...f, balance: e.target.value })} />
        </Field>
      </div>
    </Modal>
  )
}

/** Sets up the estimated Chase account, or matches an existing one to the Chase app's balance. */
function ChaseBalanceModal({ account, onClose }: { account: Account | null; onClose(): void }) {
  const s = useStore()
  const [value, setValue] = useState(account ? String(account.balance) : '')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const actual = num(value)
    const db: Tables = s.db
    if (account) {
      const fix = correction(db, account, actual)
      await s.save('transactions', fix)
      await s.save('accounts', { ...account, balance: actual })
      s.toast(fix.amount ? `Chase set to ${money(actual)} (${fix.amount > 0 ? '+' : ''}${money(fix.amount)} correction)` : 'Chase already matched')
    } else {
      const acc: Account = { id: uid(), name: 'Chase current account', institution: 'Chase', type: 'current', balance: actual, source: 'estimated', external_id: null, connection_id: null, last_synced: null }
      await s.save('accounts', acc)
      const mirrors = await newMirrors(db, acc)
      const fix = correction(db, acc, actual, mirrors)
      await s.save('transactions', [...mirrors, fix, ...mirroredAsTransfers(db, mirrors)])
      s.toast(`Chase added, with ${mirrors.length} past transfer${mirrors.length === 1 ? '' : 's'} found in your other accounts`)
    }
    setBusy(false)
    onClose()
  }
  return (
    <Modal title={account ? 'Set actual Chase balance' : 'Add Chase'} onClose={onClose}
      footer={<button className="primary" disabled={busy || !isAmount(value)} onClick={submit}>{busy ? 'Saving…' : account ? 'Set balance' : 'Add Chase'}</button>}>
      <div className="form">
        {!account && <p>Chase can't be linked, so Tally works it out instead: money you move to or from Chase in your other accounts is added automatically, and TfL top-ups can be imported. Anything else you spend on the Chase card won't show, so correct the balance now and then.</p>}
        <Field label="Balance shown in the Chase app right now (£)" hint={account ? `Tally currently estimates ${money(account.balance)}.` : undefined}>
          <input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} autoFocus />
        </Field>
      </div>
    </Modal>
  )
}

/** Balance over time, worked out backwards from today's balances. */
function BalanceChart({ accounts, txns, pick }: { accounts: Account[]; txns: Txn[]; pick?: string }) {
  const [shown, setShown] = useState(pick ?? 'total')
  const { points, lateStarts } = useMemo(() => balanceHistory(accounts, txns), [accounts, txns])
  if (points.length < 2) return <p className="muted">Balance history appears once there are a few weeks of transactions.</p>
  const series: Series[] = [{ key: shown, name: shown === 'total' ? 'All accounts' : accounts.find(a => a.id === shown)?.name ?? 'Balance', color: 'var(--series-1)' }]
  const first = points[0][shown] as number, last = points[points.length - 1][shown] as number
  const change = round2(last - first)
  const notes = lateStarts.filter(l => shown === 'total' || l.account.id === shown)
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {!pick && accounts.length > 1 && <Chips label="Show" value={shown} onChange={setShown} options={[['total', 'All accounts'], ...accounts.map(a => [a.id, a.name] as [string, string])]} />}
      <p className="muted">{change >= 0 ? 'Up' : 'Down'} <b className={change >= 0 ? 'good' : 'bad'}>{money(Math.abs(change))}</b> since {fmtDate(points[0].date, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      <Lines data={points} series={series} />
      {notes.length > 0 && <small className="muted">Worked out from your transactions. {notes.map(n => `${n.account.name} history starts ${fmtDate(n.from)}`).join('; ')}, so it's shown flat before then.</small>}
    </div>
  )
}

export default function Accounts() {
  const s = useStore()
  const { db } = s
  const navigate = useNavigate()
  const [editing, setEditing] = useState<Account | null | 'new'>(null)
  const [conns, setConns] = useState<BankConnection[] | null>(null)
  const [connErr, setConnErr] = useState('')
  const [localInfo, setLocalInfo] = useState(false)
  const [chaseModal, setChaseModal] = useState<Account | null | 'new'>(null)

  const loadConns = () => bank.connections().then(r => { setConns(r.connections); setConnErr('') }).catch(e => setConnErr((e as Error).message))
  useEffect(() => { if (s.mode === 'cloud') void loadConns() }, [s.mode, db.accounts.length, s.syncing])

  const connect = async () => {
    if (s.mode === 'local') return setLocalInfo(true)
    try {
      location.href = (await bank.authUrl()).url
    } catch (e) { s.toast(`Couldn't start bank link: ${(e as Error).message}`) }
  }
  const hasChase = db.accounts.some(isEstimated)
  const addDemo = async () => {
    const d = demoData()
    await s.save('accounts', d.accounts)
    await s.save('transactions', d.transactions)
    setLocalInfo(false)
  }
  const groups: [string, Account[]][] = ([
    ['Everyday', db.accounts.filter(a => a.type === 'current' || a.type === 'cash')],
    ['Credit cards', db.accounts.filter(a => a.type === 'credit')],
    ['Savings and investments', db.accounts.filter(a => a.type === 'savings' || a.type === 'investment')],
  ] as [string, Account[]][]).filter(([, list]) => list.length > 0)

  return (
    <Page title="Accounts" actions={<>
      <button onClick={() => s.syncBanks()} disabled={s.syncing}>{s.syncing ? 'Updating…' : 'Refresh'}</button>
      <button className="primary" onClick={connect}>+ Link a bank</button>
    </>}>
      {db.accounts.length > 0 && (
        <div className="card" style={{ display: 'grid', gap: 12 }}>
          <div className="stat"><span className="stat-label">Net worth</span><strong className="num">{money(netWorth(db.accounts))}</strong>
            <span className="stat-sub">{money0(cashAvailable(db.accounts))} ready to spend · {money0(sum(db.accounts.filter(a => a.type === 'savings' || a.type === 'investment').map(a => a.balance)))} saved and invested</span></div>
          <BalanceChart accounts={db.accounts} txns={db.transactions} />
        </div>
      )}
      {!db.accounts.length ? <div className="card"><Empty title="No accounts yet" emoji="🏦">Link a bank for automatic updates, or add an account by hand and import its statements.</Empty></div> : groups.map(([title, list]) => (
        <div className="card" key={title}>
          <div className="card-head"><h2>{title}</h2><span className="num muted">{money(sum(list.map(a => a.balance)))}</span></div>
          <ul className="list">{list.map(a => (
            <li key={a.id} className="click" onClick={() => navigate(`/accounts/${a.id}`)}>
              <BankDot name={a.institution || a.name} />
              <div className="row-main">
                <b>{a.name}</b>
                <small>{a.source === 'manual' ? 'Updated by hand' : isEstimated(a) ? 'Estimated from your other accounts' : a.source === 'demo' ? 'Demo' : ago(a.last_synced)}</small>
              </div>
              <strong className={`num ${a.balance < 0 ? 'bad' : ''}`}>{isEstimated(a) ? '≈ ' : ''}{money(a.balance)}</strong>
              <span className="row-chev">›</span>
            </li>
          ))}</ul>
        </div>
      ))}
      <div className="actions">
        <button onClick={() => setEditing('new')}>+ Add an account by hand</button>
        {!hasChase && db.accounts.length > 0 && <button onClick={() => setChaseModal('new')}>+ Add Chase (estimated)</button>}
      </div>
      {s.mode === 'cloud' && (
        <div className="card">
          <h2>Bank links</h2>
          {connErr ? <p className="muted">Bank linking isn't available yet: {connErr}.</p>
            : !conns?.length ? <p className="muted">No banks linked. "Link a bank" takes you to your bank to approve read-only access.</p> : (
              <ul className="list">{conns.map(c => (
                <li key={c.id}>
                  <div className="row-main"><b>{c.provider_name}</b><small>{c.status === 'ok' ? ago(c.last_synced) : 'Needs re-linking — access has expired'}</small></div>
                  {c.status !== 'ok' && <button className="primary" onClick={connect}>Re-link</button>}
                  <button className="danger" onClick={async () => { await bank.disconnect(c.id).catch(e => s.toast((e as Error).message)); void loadConns() }}>Unlink</button>
                </li>
              ))}</ul>
            )}
          <p className="muted" style={{ marginTop: 10 }}>Banks ask you to re-approve access about every 90 days. Unlinking stops updates but keeps the history. Vanguard and other investment platforms can't be linked, so add them by hand.</p>
        </div>
      )}
      {chaseModal && <ChaseBalanceModal account={chaseModal === 'new' ? null : chaseModal} onClose={() => setChaseModal(null)} />}
      {editing && <AccountModal account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {localInfo && (
        <Modal title="Link a bank" onClose={() => setLocalInfo(false)} footer={<button className="primary" onClick={addDemo}>Add demo bank accounts</button>}>
          <p>Live bank links need the cloud setup (Supabase and TrueLayer keys) described in the README. Until that's done you can import CSV statements into a manual account, or add demo accounts to see how automatic updates behave.</p>
        </Modal>
      )}
    </Page>
  )
}

/** One account: its balance over time, what you can do with it, and its payments. */
export function AccountDetail() {
  const { id = '' } = useParams()
  const s = useStore()
  const { db } = s
  const [editing, setEditing] = useState(false)
  const [chaseModal, setChaseModal] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const tflRef = useRef<HTMLInputElement>(null)
  const a = db.accounts.find(x => x.id === id)
  const txns = useMemo(() => db.transactions.filter(t => t.account_id === id), [db.transactions, id])
  if (!a) return <div className="page"><Back fallback="/accounts">Accounts</Back><Empty title="This account no longer exists" /></div>

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const res = await importCsv(file, a.id, db.transactions)
      await s.save('transactions', res.rows)
      s.toast(`Imported ${res.rows.length}${res.duplicates ? `, skipped ${res.duplicates} already here` : ''}${res.unreadable ? `, ${res.unreadable} rows unreadable` : ''}`)
    } catch (e) { s.toast((e as Error).message) }
    if (fileRef.current) fileRef.current.value = ''
  }
  const onTfl = async (file: File | undefined) => {
    if (!file) return
    try {
      const res = await importTfl(file, a, db)
      const rows = [...res.rows, ...absorb(db, a.id, res.rows)]
      await s.save('transactions', rows)
      await s.save('accounts', { ...a, balance: estimatedBalance(withTxns(db, rows), a.id) })
      s.toast(!res.found ? 'No top-ups found in this file. If that looks wrong, tell me its column names.'
        : `Added ${res.rows.length} TfL top-up${res.rows.length === 1 ? '' : 's'}${res.paidElsewhere ? `; ${res.paidElsewhere} were paid from another account` : ''}${res.duplicates ? `; ${res.duplicates} already here` : ''}`)
    } catch (e) { s.toast((e as Error).message) }
    if (tflRef.current) tflRef.current.value = ''
  }

  return (
    <div className="page">
      <Back fallback="/accounts">Accounts</Back>
      <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div className="topbar" style={{ justifyContent: 'flex-start' }}>
          <BankDot name={a.institution || a.name} />
          <div className="row-main"><h2>{a.name}</h2><small className="muted">{a.institution || 'Manual'} · {TYPES.find(t => t[0] === a.type)?.[1]} · {a.source === 'bank' ? ago(a.last_synced) : isEstimated(a) ? 'estimated' : a.source === 'demo' ? 'demo' : 'updated by hand'}</small></div>
        </div>
        <div className="stat"><strong className={`num ${a.balance < 0 ? 'bad' : ''}`}>{isEstimated(a) ? '≈ ' : ''}{money(a.balance)}</strong></div>
        <div className="actions">
          {isEstimated(a) && <button className="primary" onClick={() => setChaseModal(true)}>Set actual balance</button>}
          {isEstimated(a) && <button onClick={() => tflRef.current?.click()}>Import TfL top-ups</button>}
          {a.source !== 'bank' && !isEstimated(a) && <button onClick={() => fileRef.current?.click()}>Import statement (CSV)</button>}
          <button onClick={() => setEditing(true)}>Edit</button>
        </div>
        {isEstimated(a) && <small className="muted">Transfers to and from this account in your linked banks are added automatically. Spending on its own card isn't visible, so set the actual balance now and then.</small>}
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={e => onFile(e.target.files?.[0])} />
        <input ref={tflRef} type="file" accept=".csv,text/csv" hidden onChange={e => onTfl(e.target.files?.[0])} />
      </div>
      <div className="card"><h2>Balance over time</h2><BalanceChart accounts={[a]} txns={txns} pick={a.id} /></div>
      <div className="card">
        <div className="card-head"><h2>Payments</h2><span className="muted">{txns.length}</span></div>
        <TxnList txns={txns} empty="No payments in this account yet" />
      </div>
      {editing && <AccountModal account={a} onClose={() => setEditing(false)} />}
      {chaseModal && <ChaseBalanceModal account={a} onClose={() => setChaseModal(false)} />}
    </div>
  )
}
