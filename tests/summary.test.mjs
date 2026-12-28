// Runs the real `jarvis-summary` function against a stand-in database holding made-up data for two people.
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { after, before, beforeEach, mock, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { bundle } from '../scripts/build-summary.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const tmp = mkdtempSync(join(root, 'node_modules', '.tally-test-'))
const newKey = () => `tly_${randomBytes(32).toString('base64url')}`
const sha = s => createHash('sha256').update(s).digest('hex')
const ANN = randomUUID(), BEN = randomUUID()

let app, serve, server, tables, log, broken
const acc = (o = {}) => ({ id: randomUUID(), name: 'Everyday', institution: 'Testbank', type: 'current', balance: 0, source: 'manual', ...o })
const txn = (a, date, amount, o = {}) => ({ id: randomUUID(), account_id: a.id, date, amount, description: 'Corner shop', category: 'Groceries', source: 'manual', external_id: null, ...o })
const bill = (name, amount, next_due, o = {}) => ({ id: randomUUID(), name, amount, kind: 'bill', frequency: 'monthly', next_due, active: true, ...o })
const own = (user_id, t) => { for (const name of ['accounts', 'transactions', 'recurring', 'budgets']) tables[name].push(...(t[name] ?? []).map(r => ({ ...r, user_id }))) }
const connect = user_id => { const key = newKey(); tables.jarvis_keys = tables.jarvis_keys.filter(k => k.user_id !== user_id).concat({ user_id, key_hash: sha(key) }); return key }
const call = (key, method = 'GET') => serve(new Request('https://x.test/functions/v1/jarvis-summary', { method, headers: key ? { 'x-jarvis-key': key } : {} }))
const read = async key => { const r = await call(key); assert.equal(r.status, 200); return r.json() }
const at = iso => mock.timers.enable({ apis: ['Date'], now: new Date(iso) })

before(async () => {
  // Just enough of Supabase's data API: eq filters, column choice, order by id and paging.
  server = createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), table = u.pathname.split('/').pop()
    log.push({ method: req.method, table, user: u.searchParams.get('user_id'), select: u.searchParams.get('select') })
    if (broken) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"message":"secret detail about accounts"}') }
    let rows = tables[table]
    for (const [k, v] of u.searchParams) if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === v.slice(3))
    const cols = u.searchParams.get('select').split(',')
    for (const r of rows) for (const c of cols) assert.ok(c in r, `${table}.${c}`)
    rows = [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id))).slice(Number(u.searchParams.get('offset') ?? 0)).slice(0, Number(u.searchParams.get('limit') ?? 1000))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(rows.map(r => Object.fromEntries(cols.map(c => [c, r[c]])))))
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const env = { SUPABASE_URL: `http://127.0.0.1:${server.address().port}`, SUPABASE_SERVICE_ROLE_KEY: 'made-up' }
  globalThis.Deno = { env: { get: k => env[k] }, serve: h => { serve = h } }
  writeFileSync(join(tmp, 'app.mjs'), await bundle(join(root, 'tests/app.ts')))
  app = await import(pathToFileURL(join(tmp, 'app.mjs')))
  const dir = join(root, 'supabase/functions/jarvis-summary')
  for (const f of ['handler.ts', 'summary.js']) writeFileSync(join(tmp, f), readFileSync(join(dir, f)))
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}')
  writeFileSync(join(tmp, 'index.ts'), readFileSync(join(dir, 'index.ts'), 'utf8').replace('npm:@supabase/supabase-js@2', '@supabase/supabase-js'))
  const code = await bundle(join(tmp, 'index.ts'))
  writeFileSync(join(tmp, 'index.mjs'), code)
  await import(pathToFileURL(join(tmp, 'index.mjs')))
  app.setTimeZone('Europe/London')
})
after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }) })
beforeEach(() => { mock.timers.reset(); tables = { accounts: [], transactions: [], recurring: [], budgets: [], jarvis_keys: [] }; log = []; broken = false })

test('gives the same figures as the app, and nothing else', async () => {
  const demo = app.demoData()
  demo.transactions.push(...Array.from({ length: 1100 }, () => txn(demo.accounts[0], app.today(), -0.01))) // past one page of results
  for (const rows of Object.values(demo)) rows.sort((a, b) => a.id.localeCompare(b.id)) // the order the cloud returns
  own(ANN, demo)
  const s = await read(connect(ANN)), lts = app.leftToSpend(demo)
  assert.deepEqual(Object.keys(s), ['v', 'asOf', 'currency', 'payday', 'leftToSpend', 'bills', 'budgets'])
  assert.equal(s.v, 1); assert.equal(s.currency, 'GBP'); assert.ok(Math.abs(Date.now() - Date.parse(s.asOf)) < 5000)
  assert.equal(s.payday, lts.pay.date); assert.equal(s.leftToSpend, lts.left)
  assert.deepEqual(s.bills, app.billsBefore(demo, app.addDays(app.today(), 32)).slice(0, 20).map(b => ({ name: b.r.name, amount: b.r.amount, due: b.due })))
  assert.deepEqual(s.budgets, app.budgetStatuses(demo).map(b => ({ name: b.budget.category, spent: b.spent, limit: b.budget.monthly_limit })))
  assert.ok(s.bills.length && s.budgets.length === 3, 'covers every part')
  const text = JSON.stringify(s)
  for (const hidden of [ANN, ...demo.accounts.flatMap(a => [a.id, a.name]), 'Salary', 'Deliveroo']) assert.ok(!text.includes(hidden), hidden)
})

test('works out unsorted payments and the estimated account as the app does on loading', async () => {
  at('2026-05-20T12:00:00Z')
  const nat = acc({ institution: 'NatWest', balance: 500, source: 'bank' }), chase = acc({ name: 'Chase', balance: 0, source: 'estimated' })
  own(ANN, {
    accounts: [nat, chase],
    transactions: [txn(nat, '2026-05-18', -100, { description: 'CHASE TOP UP', category: 'Transfers', source: 'bank' }), txn(nat, '2026-05-19', -12.5, { description: 'TESCO STORES 123', category: '', source: 'bank' })],
    budgets: [{ id: randomUUID(), category: 'Groceries', monthly_limit: 200 }],
  })
  const s = await read(connect(ANN))
  assert.equal(s.leftToSpend, 600) // 500 plus the £100 that arrived in Chase
  assert.deepEqual(s.budgets, [{ name: 'Groceries', spent: 12.5, limit: 200 }])
})

test('a late transfer to Chase leaves a matched balance alone and never counts as spending', async () => {
  at('2026-05-20T12:00:00Z')
  const nat = acc({ institution: 'NatWest', balance: 500, source: 'bank' }), chase = acc({ name: 'Chase', balance: 300, source: 'estimated' })
  own(ANN, {
    accounts: [nat, chase],
    transactions: [txn(nat, '2026-05-10', -100, { description: 'CHASE TOP UP', category: 'Other', source: 'bank' }), txn(chase, '2026-05-15', 300, { category: 'Transfers', source: 'adjustment' })],
    budgets: [{ id: randomUUID(), category: 'Other', monthly_limit: 50 }],
  })
  const s = await read(connect(ANN))
  assert.equal(s.leftToSpend, 800)
  assert.equal(s.budgets[0].spent, 0)
})

test('month ends: a bill on the 31st keeps its day, and one due on the last day counts', async () => {
  at('2026-03-05T12:00:00Z')
  own(ANN, { accounts: [acc({ balance: 100 })], recurring: [bill('Rent', 40, '2026-01-31')] })
  const s = await read(connect(ANN))
  assert.deepEqual(s.bills, [{ name: 'Rent', amount: 40, due: '2026-03-31' }])
  assert.equal(s.payday, null); assert.equal(s.leftToSpend, 60)
})

test('says null or empty when Tally has no figure', async () => {
  assert.deepEqual({ ...await read(connect(ANN)), asOf: 0 }, { v: 1, asOf: 0, currency: 'GBP', payday: null, leftToSpend: null, bills: [], budgets: [] })
  own(ANN, { accounts: [acc({ balance: 40 })] })
  const s = await read(connect(ANN))
  assert.equal(s.payday, null); assert.equal(s.leftToSpend, 40)
})

test('bills: today to 31 days ahead, soonest first, at most 20, without paid-today, cancelled or income', async () => {
  at('2026-03-10T12:00:00Z')
  const a = acc({ balance: 100 })
  own(ANN, { accounts: [a], transactions: [txn(a, '2026-03-10', -30, { category: 'Bills & utilities' })], recurring: [
    bill('Last day', 5, '2026-04-10', { frequency: 'yearly' }), bill('Too late', 5, '2026-04-11', { frequency: 'yearly' }), bill('Due today', 9, '2026-03-10', { frequency: 'yearly' }),
    bill('Paid today', 30, '2026-03-10', { frequency: 'yearly' }), bill('Cancelled', 5, '2026-03-12', { active: false }), bill('Pay', 900, '2026-03-28', { kind: 'income' })] })
  const s = await read(connect(ANN))
  assert.deepEqual(s.bills.map(b => [b.name, b.due]), [['Due today', '2026-03-10'], ['Last day', '2026-04-10']])
  assert.equal(s.payday, '2026-03-27') // the 28th is a Saturday, so monthly pay comes the Friday before
  own(ANN, { recurring: Array.from({ length: 30 }, (_, i) => bill(`B${i}`, 1, '2026-03-15')) })
  assert.equal((await read(connect(ANN))).bills.length, 20)
})

test('uses the UK date, not the server\'s', async () => {
  at('2026-07-31T23:30:00Z') // already 1 August in London
  const a = acc({ balance: 10 })
  own(ANN, { accounts: [a], transactions: [txn(a, '2026-07-31', -80), txn(a, '2026-08-01', -3)], budgets: [{ id: randomUUID(), category: 'Groceries', monthly_limit: 50 }] })
  assert.equal((await read(connect(ANN))).budgets[0].spent, 3)
})

test('each key opens only its owner\'s figures, and the function only reads', async () => {
  own(ANN, { accounts: [acc({ balance: 111 })] }); own(BEN, { accounts: [acc({ balance: 222 })], recurring: [bill('Ben bill', 1, app.today())] })
  const ann = connect(ANN), ben = connect(BEN)
  assert.equal((await read(ann)).leftToSpend, 111)
  assert.ok(log.filter(r => r.table !== 'jarvis_keys').every(r => r.user === `eq.${ANN}`))
  assert.equal((await read(ben)).leftToSpend, 221)
  assert.ok(log.every(r => r.method === 'GET'))
  assert.ok(!log.some(r => r.table === 'bank_connections'))
})

test('401 for a missing, malformed, wrong, replaced or revoked key', async () => {
  own(ANN, { accounts: [acc()] })
  const old = connect(ANN), key = connect(ANN)
  for (const bad of ['', 'tly_short', sha(key), newKey(), old]) {
    const r = await call(bad); assert.equal(r.status, 401); assert.deepEqual(Object.keys(await r.json()), ['error'])
  }
  await read(key)
  tables.jarvis_keys = []
  assert.equal((await call(key)).status, 401)
  assert.ok(!log.some(r => JSON.stringify(r).includes(key)))
})

test('405 for anything but GET, before the key is looked at', async () => {
  const key = connect(ANN)
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) assert.equal((await call(key, m)).status, 405, m)
  assert.equal(log.length, 0)
})

test('a server problem gives a plain 500 with no detail', async () => {
  const key = connect(ANN); broken = true
  const r = await call(key)
  assert.equal(r.status, 500); assert.ok(!(await r.text()).includes('secret'))
})
