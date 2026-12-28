// Runs the real `bank` function against a stand-in bank and database, on made-up data.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { bundle } from '../scripts/build-summary.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const tmp = mkdtempSync(join(root, 'node_modules', '.tally-test-'))
const realFetch = globalThis.fetch
const env = { SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'made-up', CRON_SECRET: 'tick', TRUELAYER_ENV: 'sandbox' }
const ANN = randomUUID(), DAY = 86400_000
const ago = n => new Date(Date.now() - n * DAY).toISOString()
const reply = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
let serve, tables, bankAccounts, asked, down

// Just enough of Supabase's data API: eq/gte/lt filters, insert, insert-or-ignore, update and delete.
async function database(url, init) {
  const table = url.pathname.split('/').pop(), method = init.method ?? 'GET', headers = new Headers(init.headers)
  const hit = r => [...url.searchParams].every(([k, v]) => {
    const [, op, val] = /^(eq|gte|lt)\.(.*)$/s.exec(v) ?? []
    return !op || (op === 'eq' ? String(r[k]) === val : op === 'gte' ? r[k] >= val : r[k] < val)
  })
  let rows = tables[table].filter(hit)
  const [by, dir] = url.searchParams.get('order')?.split('.') ?? []
  if (by) rows.sort((a, b) => (a[by] < b[by] ? -1 : a[by] > b[by] ? 1 : 0) * (dir === 'desc' ? -1 : 1))
  if (method === 'POST') {
    rows = [JSON.parse(init.body)].flat().filter(r => !(headers.get('prefer') ?? '').includes('ignore-duplicates') || !tables[table].some(x => x.external_id === r.external_id))
      .map(r => ({ id: randomUUID(), ...(table === 'transactions' ? { category: '', notes: '' } : {}), ...r }))
    tables[table].push(...rows)
  } else if (method === 'PATCH') rows.forEach(r => Object.assign(r, JSON.parse(init.body)))
  else if (method === 'DELETE') {
    tables[table] = tables[table].filter(r => !hit(r))
    if (table === 'bank_connections') for (const a of tables.accounts) if (rows.some(r => r.id === a.connection_id)) a.connection_id = null
  }
  return reply((headers.get('accept') ?? '').includes('pgrst.object') ? rows[0] : rows)
}
function bank(url, init) {
  const token = new Headers(init.headers).get('authorization').slice(7)
  if (down.has(token)) return reply({}, 401)
  asked.push(`${token} ${url.pathname}${url.search}`)
  const [, id, part] = /\/data\/v1\/accounts(?:\/([^/]+)\/(\w+))?$/.exec(url.pathname) ?? []
  if (url.pathname.endsWith('/cards')) return reply({}, 501) // like a bank with no cards
  if (!id) return reply({ results: Object.keys(bankAccounts).map(account_id => ({ account_id, provider: { display_name: 'Testbank' } })) })
  return reply({ results: part === 'balance' ? [{ current: 50 }] : bankAccounts[id] })
}

before(async () => {
  globalThis.fetch = async (input, init = {}) => { const url = new URL(input); return url.host === 'db.test' ? database(url, init) : bank(url, init) }
  globalThis.Deno = { env: { get: k => env[k] }, serve: h => { serve = h } }
  const dir = join(root, 'supabase/functions/bank')
  writeFileSync(join(tmp, 'copies.ts'), readFileSync(join(dir, 'copies.ts')))
  writeFileSync(join(tmp, 'index.ts'), readFileSync(join(dir, 'index.ts'), 'utf8').replaceAll('npm:@supabase/supabase-js@2', '@supabase/supabase-js'))
  writeFileSync(join(tmp, 'index.mjs'), await bundle(join(tmp, 'index.ts')))
  await import(pathToFileURL(join(tmp, 'index.mjs')))
})
after(() => { globalThis.fetch = realFetch; rmSync(tmp, { recursive: true, force: true }) })
beforeEach(() => { tables = { bank_connections: [], accounts: [], transactions: [], receipts: [] }; bankAccounts = { acc1: [] }; asked = []; down = new Set() })

const link = (access_token, created, last_synced = null, provider_name = 'Testbank') => {
  const c = { id: randomUUID(), user_id: ANN, provider_name, access_token, refresh_token: null, expires_at: ago(-1), last_synced, status: 'ok', created_at: ago(created) }
  tables.bank_connections.push(c)
  return c
}
const entry = (transaction_id, daysAgo, amount, description) => ({ transaction_id, timestamp: ago(daysAgo), amount, description })
const sync = async () => (await serve(new Request('https://x.test/bank', { method: 'POST', headers: { 'x-cron-secret': 'tick' } }))).json()
const saved = () => tables.transactions.map(t => t.external_id.slice(3)).sort()

test('a payment listed early and again once settled is saved once', async () => {
  link('t', 5)
  bankAccounts.acc1 = [entry('early', 2, -13.7, 'CAFE.CO.UK'), entry('settled', 2, -13.7, '1234 19DEC26 CAFE.CO.UK LONDON GB'), entry('other', 2, -9, 'CAFE.CO.UK')]
  assert.deepEqual(await sync(), { added: 2, errors: [] })
  assert.deepEqual(saved(), ['other', 'settled'])
  assert.equal((await sync()).added, 0)
  assert.deepEqual(saved(), ['other', 'settled'])
})
test('a copy saved earlier hands its category, note and receipt to the settled payment', async () => {
  link('t', 5)
  bankAccounts.acc1 = [entry('early', 3, -20, 'CAFE.CO.UK')]
  await sync()
  const copy = tables.transactions[0]
  Object.assign(copy, { category: 'Eating out', notes: 'Birthday' })
  tables.receipts.push({ id: randomUUID(), transaction_id: copy.id })
  bankAccounts.acc1 = [entry('settled', 2, -20, '1234 19DEC26 CAFE.CO.UK LONDON GB')]
  await sync()
  assert.deepEqual(saved(), ['settled'])
  const [t] = tables.transactions
  assert.deepEqual([t.category, t.notes, tables.receipts[0].transaction_id], ['Eating out', 'Birthday', t.id])
})
test('real repeat purchases are all kept', async () => {
  link('t', 5)
  bankAccounts.acc1 = [
    entry('a', 3, -3, '1234 18DEC26 METRO LONDON GB'), entry('b', 3, -3, '1234 18DEC26 METRO LONDON GB'), // two settled
    entry('c', 1, -3, 'METRO'), // bought again later, not settled yet
    entry('d', 3, -3, 'METROPOLIS'), entry('e', 3, 3, 'METRO'), // another shop, and a refund
  ]
  await sync()
  assert.deepEqual(saved(), ['a', 'b', 'c', 'd', 'e'])
})
test('linking a bank again takes over its accounts and clears the old link', async () => {
  const old = link('old', 90, ago(1))
  tables.accounts.push({ id: 'A', user_id: ANN, external_id: 'tl:acc1', connection_id: old.id, last_synced: ago(1), balance: 1 })
  const fresh = link('new', 0)
  down.add('old')
  assert.deepEqual(await sync(), { added: 0, errors: [] })
  assert.deepEqual(tables.bank_connections.map(c => c.id), [fresh.id])
  assert.deepEqual(tables.accounts.map(a => [a.id, a.connection_id, a.balance]), [['A', fresh.id, 50]])
  assert.ok(asked.some(a => a.includes(`from=${ago(11).slice(0, 10)}`)), 'carries on from the last sync')
})
test('other links are kept', async () => {
  const other = link('b', 90, ago(1), 'Otherbank'), second = link('s', 80, ago(1)), never = link('n', 70)
  tables.accounts.push({ id: 'S', user_id: ANN, external_id: 'tl:acc9', connection_id: second.id, last_synced: ago(1), balance: 1 })
  const fresh = link('new', 0)
  for (const t of ['b', 's', 'n']) down.add(t)
  assert.equal((await sync()).errors.length, 3)
  assert.deepEqual([other, second, never, fresh].map(c => c.status), ['error', 'error', 'error', 'ok'])
  assert.deepEqual(new Set(tables.bank_connections.map(c => c.id)), new Set([other.id, second.id, never.id, fresh.id]))
})
