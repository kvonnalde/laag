import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { HomePage } from './features/home/HomePage'
import { TripsPage } from './features/trips/TripsPage'
import { TripPanel, TripWorkspace } from './features/trips/TripWorkspace'
import { InsightsPage } from './features/insights/InsightsPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { errorMessage, useLaagStore } from './stores/useLaagStore'
import { Button } from './components/ui/button'

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null }
  static getDerivedStateFromError(error: unknown) { return { error: errorMessage(error) } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('LAAG rendering error', error, info.componentStack) }
  render() {
    if (this.state.error) return <div className="startup"><h1>LAAG couldn’t display this view</h1><p role="alert">{this.state.error}</p><p>Your saved data has not been cleared.</p><Button onClick={() => window.location.reload()}>Reload app</Button></div>
    return this.props.children
  }
}
export default function App() {
  const ready = useLaagStore(s => s.ready)
  const error = useLaagStore(s => s.error)
  const initialize = useLaagStore(s => s.initialize)
  useEffect(() => {
    void initialize()
    const refresh = () => { if (!document.hidden && !useLaagStore.getState().busy) void initialize() }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [initialize])
  if (!ready) return <div className="startup"><img src="/logo.png" alt="LAAG" /><h1>{error ? 'Local storage unavailable' : 'A little adventure awaits...'}</h1>{error && <><p role="alert">{error}</p><p>Allow site storage, leave private browsing, or try another browser. Existing data has not been reset.</p><Button onClick={() => initialize()}>Retry</Button></>}</div>
  return <AppErrorBoundary><HashRouter><a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a><Routes><Route element={<Layout />}><Route index element={<HomePage />} /><Route path="trips" element={<TripsPage />} /><Route path="trips/:tripId" element={<TripWorkspace />}><Route index element={<TripPanel panel="overview" />} />{(['expenses', 'participants', 'balances', 'settlements', 'reports'] as const).map(panel => <Route key={panel} path={panel} element={<TripPanel panel={panel} />} />)}</Route><Route path="insights" element={<InsightsPage />} /><Route path="settings" element={<SettingsPage />} /><Route path="*" element={<><h1>Page not found</h1><Link to="/">Return home</Link></>} /></Route></Routes></HashRouter></AppErrorBoundary>
}
