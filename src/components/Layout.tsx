import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { ChartNoAxesCombined, Compass, House, Settings, ShieldCheck, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Capacitor } from '@capacitor/core'
import { Button } from './ui/button'
import { useLaagStore } from '../stores/useLaagStore'

const links = [{ to: '/', label: 'Home', icon: House }, { to: '/trips', label: 'Trips', icon: Compass }, { to: '/insights', label: 'Insights', icon: ChartNoAxesCombined }, { to: '/settings', label: 'Settings', icon: Settings }]
function PwaUpdates() {
  const busy = useLaagStore(s => s.busy)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisterError(error) { useLaagStore.setState({ error: `Offline installation failed: ${error.message}` }) },
  })
  return needRefresh ? <div className="notice info row-between"><span>A new offline version is available. Finish saving before updating.</span><Button disabled={busy} onClick={() => updateServiceWorker(true)}>Update app</Button></div> : null
}
export function Layout() {
  const [online, setOnline] = useState(navigator.onLine)
  const error = useLaagStore(s => s.error)
  const busy = useLaagStore(s => s.busy)
  const clearError = useLaagStore(s => s.clearError)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  return <div className="app-shell"><aside className="sidebar"><NavLink to="/" className="brand"><img src="/logo.png" alt="" /><div><strong>LAAG<span>.</span></strong><small>MAKE MEMORIES, NOT MATH</small></div></NavLink><p className="nav-caption">YOUR TRAVEL COMPANION</p><nav aria-label="Main navigation">{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'}><Icon size={20} /><span>{label}</span></NavLink>)}</nav><div className="sidebar-bottom"><ShieldCheck size={22} /><strong>Made for the journey.</strong><p>Offline-first. No accounts.<br />Just you and your adventures.</p><span className="local-badge"><i />Stored on your device</span></div></aside>
    <div className="app-content"><header className="topbar"><NavLink className="mobile-brand" to="/"><img src="/logo.png" alt="" />LAAG.</NavLink><span className="topbar-note">A little planning. A lot of living.</span><span className="storage-status">{online ? <ShieldCheck size={16} /> : <WifiOff size={16} />}{busy ? 'Saving...' : online ? 'Saved on this device' : 'Offline · saved locally'}</span></header>
      <main id="main-content" tabIndex={-1}>{error && <div className="notice error global-error" role="alert"><span>{error}</span><Button variant="ghost" size="icon" aria-label="Dismiss error" onClick={clearError}><X /></Button></div>}{!Capacitor.isNativePlatform() && <PwaUpdates />}<Outlet /><footer className="app-credit">Developed by Kurt Vonn Alde</footer></main>
    </div><nav className="bottom-nav" aria-label="Mobile navigation">{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'}><Icon size={21} /><span>{label}</span></NavLink>)}</nav>
  </div>
}
