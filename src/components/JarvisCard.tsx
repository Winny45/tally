import { useEffect, useState } from 'react'
import { jarvis } from '../lib/backend'
import { useStore } from '../lib/store'
import { fmtDate, iso } from '../lib/util'

/** Settings card: makes and revokes the key that lets Jarvis read the money summary. */
export function JarvisCard() {
  const { toast } = useStore()
  const [since, setSince] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [key, setKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    jarvis.since().then(d => { if (live) { setSince(d); setState('ready') } }, () => { if (live) setState('unavailable') })
    return () => { live = false }
  }, [])

  const run = async (what: () => Promise<void>) => {
    setBusy(true)
    try { await what() } catch (e) { toast(`That didn't work: ${(e as Error).message}`) } finally { setBusy(false) }
  }
  const connect = () => run(async () => { setKey(await jarvis.connect()); setSince(new Date().toISOString()) })
  const revoke = () => run(async () => { await jarvis.revoke(); setKey(null); setSince(null); toast('Jarvis can no longer read your summary') })
  const copy = () => navigator.clipboard.writeText(key!).then(() => toast('Key copied'), () => toast("Couldn't copy. Select the key and copy it yourself."))

  return (
    <div className="card">
      <h2>Jarvis</h2>
      <p className="muted" style={{ marginBottom: 12 }}>Lets Jarvis read a short summary: left to spend, payday, bills due in the next 31 days and budgets. It can't see transactions or balances, or change anything.</p>
      {key && (
        <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
          <p>Paste this key into Jarvis now. <b>It won't be shown again.</b></p>
          <input readOnly value={key} aria-label="Jarvis key" onFocus={e => e.target.select()} style={{ width: '100%', fontFamily: 'monospace' }} />
          <div className="actions"><button className="primary" onClick={copy}>Copy key</button><button onClick={() => setKey(null)}>Done</button></div>
        </div>
      )}
      {state === 'loading' ? <p className="muted">Checking…</p>
        : state === 'unavailable' ? <p>The Jarvis link can't be reached right now, or hasn't been set up on the server yet.</p>
        : since ? <div className="actions"><p style={{ flex: 1 }}>Connected. Key made {fmtDate(iso(new Date(since)))}.</p><button className="danger" disabled={busy} onClick={revoke}>Revoke</button></div>
        : <button className="primary" disabled={busy} onClick={connect}>Connect Jarvis</button>}
    </div>
  )
}
