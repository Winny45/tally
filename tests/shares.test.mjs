// A housemate paying their half of a bill lowers that bill; it isn't income. Made-up data.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { bundle } from '../scripts/build-summary.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const tmp = mkdtempSync(join(root, 'node_modules', '.tally-test-'))
let app
before(async () => { writeFileSync(join(tmp, 'app.mjs'), await bundle(join(root, 'tests/app.ts'))); app = await import(pathToFileURL(join(tmp, 'app.mjs'))) })
after(() => rmSync(tmp, { recursive: true, force: true }))

let n = 0
const txn = (date, amount, description, category = '', account_id = 'a') => ({ id: `t${n++}`, account_id, date, amount, description, category, notes: '', source: 'bank', external_id: null })
const accounts = [{ id: 'a', institution: 'Testbank' }, { id: 'b', institution: 'Otherbank' }]
const sort = (...transactions) => {
  const changed = new Map(app.smartSort({ accounts, transactions }, false).map(t => [t.id, t]))
  return transactions.map(t => (changed.get(t.id) ?? t).category)
}

test('exactly half of a household bill coming in is a share of it', () => {
  assert.deepEqual(sort(txn('2026-05-01', -201.55, 'ANYTOWN COUNCIL TAX'), txn('2026-05-01', 100.77, 'Sam Example', '', 'b')), ['Housing', 'Housing'])
  assert.deepEqual(sort(txn('2026-05-01', -201.55, 'ANYTOWN COUNCIL TAX'), txn('2026-05-03', 100.78, 'Sam Example', '', 'b')), ['Housing', 'Housing'], 'either way it rounds')
  assert.deepEqual(sort(txn('2026-05-04', -200, 'ANYTOWN COUNCIL TAX'), txn('2026-05-01', 100, 'Sam Example', 'Income', 'b')), ['Housing', 'Housing'], 'paid before the bill arrived')
})
test('other money in is left alone', () => {
  const [, amount, late, chosen] = sort(txn('2026-05-01', -200, 'ANYTOWN COUNCIL TAX', 'Housing'), txn('2026-05-01', 60, 'Sam Example', '', 'b'), txn('2026-05-20', 100, 'Sam Example', '', 'b'), txn('2026-05-01', 100, 'Sam Example', 'Income', 'b'))
  assert.deepEqual([amount, late, chosen], ['Income', 'Income', 'Income'])
})
test("a share doesn't decide where the housemate's other payments go", () => {
  assert.equal(sort(txn('2026-05-01', 100, 'Sam Example', 'Housing', 'b'), txn('2026-05-09', -12, 'Sam Example', '', 'b'))[1], 'Other')
})
test('a share comes off the cost and is not income', () => {
  const m = app.today().slice(0, 8) + '01'
  const txns = [txn(m, -200, 'ANYTOWN COUNCIL TAX', 'Housing'), txn(m, 100, 'Sam Example', 'Housing', 'b'), txn(m, 900, 'Work', 'Income')]
  assert.equal(app.spendIn(txns, m, m), 100)
  assert.equal(app.incomeIn(txns, m, m), 900)
  assert.deepEqual(app.byCategory(txns, m, m), [{ category: 'Housing', total: 100 }])
  assert.equal(app.monthlySeries(txns, app.inCategory('Housing'), 1, true)[0].spend, 100)
})
