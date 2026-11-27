import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

/** Clears what a phone may be holding on to (the offline copy of the app and the saved login), never your data. */
export async function resetApp(signOut: boolean) {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map(r => r.unregister()))
  } catch { /* not supported */ }
  try {
    const keys = (await caches?.keys()) ?? []
    await Promise.all(keys.map(k => caches.delete(k)))
  } catch { /* not supported */ }
  if (signOut) {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) localStorage.removeItem(k)
    } catch { /* storage unavailable */ }
  }
  location.replace(location.pathname)
}

/** What shows while Tally starts, instead of an empty screen; after a while it offers ways out. */
export function Splash({ slow }: { slow: boolean }) {
  return (
    <div className="auth">
      <div className="card" style={{ textAlign: 'center', justifyItems: 'center' }}>
        <img src="icon-192.png" alt="" width={56} height={56} style={{ borderRadius: 16 }} />
        <h2>{slow ? 'This is taking longer than usual' : 'Opening Tally…'}</h2>
        {slow && (
          <>
            <p className="muted">Tally can't reach its server. Check your connection; if it's fine, the server may be paused (it pauses after a week unused).</p>
            <button className="primary" onClick={() => location.reload()}>Try again</button>
            <button onClick={() => resetApp(false)}>Refresh the app</button>
            <button className="link" onClick={() => resetApp(true)}>Sign out and sign in again</button>
          </>
        )}
      </div>
    </div>
  )
}

/** Catches anything that would otherwise blank the screen and shows the reason with a way back. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('Tally crashed', error, info.componentStack) }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="auth">
        <div className="card">
          <h2>Tally hit a problem</h2>
          <p className="muted">Your data is safe. Try again, and if this keeps happening, send a screenshot of this message.</p>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem', background: 'var(--sunken)', padding: 12, borderRadius: 12, margin: 0 }}>{error.message}</pre>
          <button className="primary" onClick={() => location.reload()}>Try again</button>
          <button onClick={() => resetApp(false)}>Refresh the app</button>
          <button className="link" onClick={() => resetApp(true)}>Sign out and sign in again</button>
        </div>
      </div>
    )
  }
}
