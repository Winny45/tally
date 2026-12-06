import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { bank, supabase } from './lib/backend'
import { Splash } from './components/Recovery'
import { StoreProvider, useStore } from './lib/store'
import Accounts, { AccountDetail } from './pages/Accounts'
import Activity from './pages/Activity'
import { CategoryDetail, MerchantDetail } from './pages/Drill'
import Home from './pages/Home'
import Plan from './pages/Plan'
import Receipts from './pages/Receipts'
import Settings from './pages/Settings'

const ICONS: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  accounts: 'M3 7h18v12H3zM3 11h18M7 15h3',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  plan: 'M8 3v4M16 3v4M3 9h18M5 5h14v16H5zM8 13h3M8 17h6',
  receipt: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 100-8 4 4 0 000 8z',
  settings: 'M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2M16 4v4M8 10v4M16 16v4',
}
const Icon = ({ name }: { name: string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>

/** The four places you go every day; Receipts and Settings live in the menu. */
const TABS: [string, string, string][] = [['/', 'Home', 'home'], ['/activity', 'Activity', 'list'], ['/plan', 'Plan', 'plan'], ['/accounts', 'Accounts', 'accounts']]
const EXTRA: [string, string, string][] = [['/receipts', 'Receipts', 'receipt'], ['/settings', 'Settings', 'settings']]

/** Each new screen starts at the top, not wherever the last one was scrolled to. */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function Shell() {
  const s = useStore()
  // Returning from the bank's consent screen: finish the link, then pull transactions.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const code = q.get('code'), state = q.get('state'), err = q.get('error')
    if (!code && !err) return
    history.replaceState(null, '', location.pathname + location.hash)
    if (err) return s.toast(`Bank link cancelled: ${err}`)
    // The server checks that `state` was issued to this signed-in user, so this works in any tab.
    s.toast('Finishing bank link…')
    bank.exchange(code!, state ?? '').then(() => s.syncBanks()).catch(e => s.toast(`Bank link failed: ${(e as Error).message}`))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="shell">
      <ScrollToTop />
      <nav className="side">
        <div className="brand"><img src="icon-192.png" alt="" />Tally</div>
        {TABS.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}
        <div className="spacer" />
        {EXTRA.map(([to, label, icon]) => <NavLink key={to} to={to}><Icon name={icon} />{label}</NavLink>)}
        <div className="mode">{s.mode === 'cloud' ? 'Synced across your devices' : 'Stored on this device only'}</div>
      </nav>
      <main>
        {!s.ready ? <div className="page"><p className="muted">Loading your money…</p></div> : (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/activity" element={<Activity />} />
            <Route path="/activity/category/:name" element={<CategoryDetail />} />
            <Route path="/activity/shop/:key" element={<MerchantDetail />} />
            <Route path="/plan" element={<Plan />} />
            <Route path="/plan/:section" element={<Plan />} />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/accounts/:id" element={<AccountDetail />} />
            <Route path="/receipts" element={<Receipts />} />
            <Route path="/settings" element={<Settings />} />
            {/* addresses from the earlier layout */}
            <Route path="/transactions" element={<Navigate to="/activity" replace />} />
            <Route path="/spending" element={<Navigate to="/activity" replace />} />
            <Route path="/bills" element={<Navigate to="/plan/bills" replace />} />
            <Route path="/savings" element={<Navigate to="/plan/budgets" replace />} />
            <Route path="/forecast" element={<Navigate to="/plan/forecast" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      <nav className="tabbar">
        {TABS.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}
      </nav>
      {s.toastMsg && <div className="toast" role="status">{s.toastMsg}</div>}
    </div>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async (e: FormEvent, signUp: boolean) => {
    e.preventDefault()
    setBusy(true)
    const { error, data } = signUp
      ? await supabase!.auth.signUp({ email, password })
      : await supabase!.auth.signInWithPassword({ email, password })
    setBusy(false)
    setMsg(error ? error.message : signUp && !data.session ? 'Check your email to confirm your account, then sign in.' : '')
  }
  return (
    <div className="auth">
      <form className="card" onSubmit={e => go(e, false)}>
        <div className="brand" style={{ padding: 0 }}><img src="icon-192.png" alt="" />Tally</div>
        <p className="muted">Sign in to see your money on every device.</p>
        <label className="field"><span>Email</span><input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" required minLength={8} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        {msg && <p className="bad">{msg}</p>}
        <button className="primary" disabled={busy}>Sign in</button>
        <button type="button" disabled={busy} onClick={e => go(e, true)}>Create account</button>
      </form>
    </div>
  )
}

export default function App() {
  const [signedIn, setSignedIn] = useState<boolean | null>(supabase ? null : true)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!supabase) return
    const timer = window.setTimeout(() => setSlow(true), 8000)
    supabase.auth.getSession()
      .then(({ data }) => setSignedIn(!!data.session))
      .catch(() => setSignedIn(false)) // a broken saved login means signing in again, not a blank screen
      .finally(() => clearTimeout(timer))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session))
    return () => { clearTimeout(timer); data.subscription.unsubscribe() }
  }, [])
  if (signedIn === null) return <Splash slow={slow} />
  if (!signedIn) return <SignIn />
  return <StoreProvider><HashRouter><Shell /></HashRouter></StoreProvider>
}
