// Supabase Edge Function: a read-only money summary for Jarvis, opened with a key made in Settings.
//   GET, header x-jarvis-key: tly_...
// Deploy with --no-verify-jwt: the caller has no Tally login, and the key is checked here.
// summary.js is generated from src/lib/summary.ts (`npm run build:summary`), so the figures match the app's.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handler } from './handler.ts'
import { jarvisSummary, setTimeZone } from './summary.js'

setTimeZone('Europe/London') // servers run in UTC; "today" must be the UK's

// The service role is needed because the caller isn't signed in, so this client refuses anything but reads.
const readOnly: typeof fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  return method === 'GET' ? fetch(input, init) : Promise.reject(new Error('read-only'))
}
const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: readOnly },
})

/** Every row of one person's table, in the same order the app loads them. */
async function rows(table: string, columns: string, userId: string) {
  const out: Record<string, unknown>[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).eq('user_id', userId).order('id').range(from, from + 999)
    if (error) throw error
    out.push(...(data as unknown as Record<string, unknown>[]))
    if (data.length < 1000) return out
  }
}

Deno.serve(handler({
  async ownerOf(keyHash) {
    const { data, error } = await db.from('jarvis_keys').select('user_id').eq('key_hash', keyHash).maybeSingle()
    if (error) throw error
    return data?.user_id ?? null
  },
  async summaryFor(userId) {
    const [accounts, transactions, recurring, budgets] = await Promise.all([
      rows('accounts', 'id, name, institution, type, balance, source', userId),
      rows('transactions', 'id, account_id, date, amount, description, category, source, external_id', userId),
      rows('recurring', 'id, name, amount, kind, frequency, next_due, active', userId),
      rows('budgets', 'id, category, monthly_limit', userId),
    ])
    return jarvisSummary({ accounts, transactions, recurring, budgets, receipts: [], goals: [] })
  },
}))
