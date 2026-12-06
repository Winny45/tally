import { useMemo, useState } from 'react'
import { CategorySelect, CatIcon, Empty, Field, Modal, num, Progress } from '../components/ui'
import { insights } from '../lib/analytics'
import { useStore } from '../lib/store'
import { budgetStatuses, suggestBudgets } from '../lib/tracking'
import type { Budget, Goal } from '../lib/types'
import { daysBetween, fmtDate, money, money0, sum, today, uid } from '../lib/util'

const TAG = { tip: '💡', warn: '👀', good: '🎉' }

export function BudgetModal({ item, category: preset, suggested, onClose }: { item: Budget | null; category?: string; suggested?: number; onClose(): void }) {
  const { save, remove } = useStore()
  const [category, setCategory] = useState(item?.category ?? preset ?? 'Groceries')
  const [limit, setLimit] = useState(String(item?.monthly_limit ?? suggested ?? ''))
  return (
    <Modal title={item ? 'Edit budget' : 'Add budget'} onClose={onClose} footer={<>
      {item && <button className="danger" onClick={async () => { await remove('budgets', item.id); onClose() }}>Delete</button>}
      <button className="primary" disabled={num(limit) <= 0} onClick={async () => { await save('budgets', { id: item?.id ?? uid(), category, monthly_limit: num(limit) }); onClose() }}>Save</button>
    </>}>
      <div className="form">
        <Field label="Category"><CategorySelect value={category} onChange={setCategory} /></Field>
        <Field label="Monthly limit (£)" hint={suggested && !item ? `Suggested from your average spending.` : undefined}><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

function GoalModal({ item, onClose }: { item: Goal | null; onClose(): void }) {
  const { save, remove } = useStore()
  const [f, setF] = useState({ name: item?.name ?? '', target: String(item?.target ?? ''), saved: String(item?.saved ?? '0'), target_date: item?.target_date ?? '' })
  return (
    <Modal title={item ? 'Edit goal' : 'Add savings goal'} onClose={onClose} footer={<>
      {item && <button className="danger" onClick={async () => { await remove('goals', item.id); onClose() }}>Delete</button>}
      <button className="primary" disabled={!f.name.trim() || num(f.target) <= 0}
        onClick={async () => { await save('goals', { id: item?.id ?? uid(), name: f.name.trim(), target: num(f.target), saved: num(f.saved), target_date: f.target_date || null }); onClose() }}>Save</button>
    </>}>
      <div className="form">
        <Field label="What are you saving for?"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <div className="form-row">
          <Field label="Target (£)"><input inputMode="decimal" value={f.target} onChange={e => setF({ ...f, target: e.target.value })} /></Field>
          <Field label="Saved so far (£)"><input inputMode="decimal" value={f.saved} onChange={e => setF({ ...f, saved: e.target.value })} /></Field>
        </div>
        <Field label="Target date (optional)"><input type="date" value={f.target_date} onChange={e => setF({ ...f, target_date: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}

/** Monthly budgets with pace warnings, suggested limits, and saving ideas from your own spending. */
export function BudgetsSection() {
  const { db, save, toast } = useStore()
  const [budget, setBudget] = useState<Budget | null | 'new'>(null)
  const statuses = useMemo(() => budgetStatuses(db), [db])
  const suggestions = useMemo(() => suggestBudgets(db), [db])
  const tips = useMemo(() => insights(db), [db])
  const possible = sum(tips.map(t => t.saving ?? 0))
  const totalLimit = sum(db.budgets.map(b => b.monthly_limit)), totalSpent = sum(statuses.map(s => s.spent))

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div><h2>Monthly budgets</h2>{statuses.length > 0 && <small className="muted">{money0(totalSpent)} of {money0(totalLimit)} used this month</small>}</div>
          <button onClick={() => setBudget('new')}>+ Add</button>
        </div>
        {!statuses.length ? <Empty title="No budgets yet" emoji="🎯">Set a limit for a category, or use the suggestions below.</Empty> : (
          <ul className="barlist">{statuses.map(s => (
            <li key={s.budget.id} className="pick" onClick={() => setBudget(s.budget)}>
              <CatIcon category={s.budget.category} small />
              <div className="barlist-row"><span>{s.budget.category} <em>· {money0(s.spent)} of {money0(s.budget.monthly_limit)}</em></span>
                <span className={`state ${s.state}`}>{s.state === 'over' ? `${money0(-s.left)} over` : s.state === 'pace' ? 'On pace to go over' : `${money0(s.left)} left`}</span></div>
              <Progress value={s.spent} max={s.budget.monthly_limit} over={s.state === 'over'} warn={s.state === 'pace'} marker={s.monthDone} />
            </li>
          ))}</ul>
        )}
        {statuses.length > 0 && <p className="muted" style={{ fontSize: '0.85rem', marginTop: 10 }}>The thin line marks where an even pace would be today. Tap a budget to change it.</p>}
      </div>

      {suggestions.length > 0 && (
        <div className="card">
          <div className="card-head"><h2>Suggested budgets</h2>
            <button onClick={async () => { await save('budgets', suggestions.map(s => ({ id: uid(), category: s.category, monthly_limit: s.monthly_limit }))); toast(`${suggestions.length} budgets added`) }}>Add all</button></div>
          <ul className="list">{suggestions.map(s => (
            <li key={s.category}>
              <CatIcon category={s.category} />
              <div className="row-main"><b>{s.category}</b><small>You average {money0(s.average)} a month</small></div>
              <span className="num">{money0(s.monthly_limit)}</span>
              <button onClick={() => save('budgets', { id: uid(), category: s.category, monthly_limit: s.monthly_limit })}>Add</button>
            </li>
          ))}</ul>
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Where you could save</h2>{possible > 0 && <span className="muted">Up to {money0(possible)} a year</span>}</div>
        {!tips.length ? <Empty title="Nothing to suggest yet">Once a few weeks of transactions are in, ideas based on your own spending show up here.</Empty> : (
          <div className="grid">{tips.map(t => (
            <div key={t.title} className={`insight ${t.tone}`}><span className="emoji" aria-hidden="true">{TAG[t.tone]}</span><b>{t.title}</b><p>{t.detail}</p></div>
          ))}</div>
        )}
      </div>
      {budget && <BudgetModal item={budget === 'new' ? null : budget} onClose={() => setBudget(null)} />}
    </>
  )
}

export function GoalsSection() {
  const { db } = useStore()
  const [goal, setGoal] = useState<Goal | null | 'new'>(null)
  return (
    <div className="card">
      <div className="card-head"><h2>Savings goals</h2><button onClick={() => setGoal('new')}>+ Add</button></div>
      {!db.goals.length ? <Empty title="No goals yet" emoji="🏁">Name something to save for and see how much a month gets you there.</Empty> : (
        <ul className="barlist">{db.goals.map(g => {
          const left = Math.max(0, g.target - g.saved)
          const months = g.target_date ? Math.max(1, Math.ceil(daysBetween(today(), g.target_date) / 30.4)) : null
          return (
            <li key={g.id} className="plain pick" onClick={() => setGoal(g)}>
              <div className="barlist-row"><span>{g.name}</span><span className="num">{money0(g.saved)} of {money0(g.target)}</span></div>
              <Progress value={g.saved} max={g.target} />
              <small className="muted">{left === 0 ? 'Reached 🎉' : months && g.target_date ? `${money(left / months)} a month to hit it by ${fmtDate(g.target_date, { month: 'short', year: 'numeric' })}` : `${money0(left)} to go`}</small>
            </li>
          )
        })}</ul>
      )}
      {goal && <GoalModal item={goal === 'new' ? null : goal} onClose={() => setGoal(null)} />}
    </div>
  )
}
