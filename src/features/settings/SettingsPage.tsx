import { useState } from 'react'
import { Database, Download, HardDrive, ShieldCheck, Upload } from 'lucide-react'
import type { Snapshot } from '../../types/models'
import { laagService } from '../../services/laagService'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { saveFile } from '../../services/fileService'
import { Button } from '../../components/ui/button'
import { Card } from '../../components/ui/card'
import { Field, FormError, Modal, PageHeading } from '../../components/common'

export function SettingsPage() {
  const data = useLaagStore(s => s.data)
  const run = useLaagStore(s => s.run)
  const storeBusy = useLaagStore(s => s.busy)
  const [busy, setBusy] = useState(false)
  const [incoming, setIncoming] = useState<Snapshot | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [confirmed, setConfirmed] = useState(false)
  const [recoveryReady, setRecoveryReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  async function backup(recovery = false) {
    return saveFile(new Blob([laagService.exportBackup(data)], { type: 'application/json' }), `laag-${recovery ? 'recovery-' : 'backup-'}${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  }
  return <><PageHeading eyebrow="ALWAYS YOURS" title="Settings & backups" description="Your data stays here. Keep a backup for the road ahead." />
    <div className="two-columns"><Card className="panel"><span className="stat-icon"><Database /></span><h2>Backup & restore</h2><p className="muted">Export all trips, participants, expenses and payments as a portable JSON file.</p><Button disabled={busy || storeBusy} onClick={async () => { setBusy(true); setError(null); try { setMessage(await backup()) } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) } }}><Download />Export JSON backup</Button>
      <Field label="Import a JSON backup" hint="Validated before writing. Maximum backup size: 20 MB."><input type="file" accept=".json,application/json" disabled={busy || storeBusy} onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = ''
        if (!file) return
        setError(null); setMessage(''); setBusy(true)
        try { if (file.size > 20_000_000) throw new Error('Backup exceeds the 20 MB import limit.'); setIncoming(laagService.parseBackup(await file.text())); setMode('merge'); setConfirmed(false); setRecoveryReady(false) }
        catch (err) { setError(errorMessage(err)) }
        finally { setBusy(false) }
      }} /></Field><p className="small muted">Merge preserves existing data and rejects ID conflicts. Replace creates a recovery export first, then replaces all records in a single transaction.</p></Card>
    <Card className="panel"><span className="stat-icon mint"><ShieldCheck /></span><h2>Private by design</h2><div className="detail-list"><p><span>Accounts & authentication</span><strong>Not required</strong></p><p><span>Backend & hosted database</span><strong>None</strong></p><p><span>Storage</span><strong>Local IndexedDB</strong></p><p><span>Trips / participants</span><strong>{data.trips.length} / {data.participants.length}</strong></p><p><span>Expenses / settlements</span><strong>{data.expenses.length} / {data.settlements.length}</strong></p></div><p className="notice warning">Clearing browser/site data or uninstalling the app can erase local records. Back up regularly. Private browsing may not retain your data.</p><Button variant="outline" onClick={async () => { setError(null); try { if (!navigator.storage?.persist) throw new Error('Persistent storage requests are not supported here. Keep regular backups.'); const persistent = await navigator.storage.persist(); setMessage(persistent ? 'Persistent storage granted. Backups are still recommended.' : 'Persistent storage was not granted. Back up regularly.') } catch (err) { setError(errorMessage(err)) } }}><HardDrive />Request persistent storage</Button></Card></div>
    <FormError error={error} />{message && <p role="status" className="notice success">{message}</p>}<p className="privacy-footer">LAAG 1.0 · Travel together, settle simply.</p>
    {incoming && <Modal title="Restore validated backup" description={`${incoming.trips.length} trips, ${incoming.participants.length} participants, ${incoming.expenses.length} expenses, ${incoming.settlements.length} settlements.`} onClose={() => { if (!busy) setIncoming(null) }}><Field label="Restoration mode"><select disabled={busy} value={mode} onChange={e => { setMode(e.target.value as 'merge' | 'replace'); setConfirmed(false); setRecoveryReady(false) }}><option value="merge">Merge — preserve all existing records</option><option value="replace">Replace — overwrite all local records</option></select></Field>{mode === 'replace' && <><p className="notice warning">Save and verify a recovery backup before replacement. Browser downloads cannot be verified automatically. Keep that file to recover existing records.</p><Button variant="outline" disabled={busy} onClick={async () => { setBusy(true); setError(null); try { await backup(true); setRecoveryReady(true) } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) } }}><Download />Save recovery backup</Button><label className="checkbox-label"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy || !recoveryReady} />I have verified my recovery backup and understand all current records will be replaced.</label></>}<FormError error={error} /><div className="form-actions"><Button disabled={busy} variant="outline" onClick={() => setIncoming(null)}>Cancel</Button><Button disabled={busy || storeBusy || (mode === 'replace' && (!confirmed || !recoveryReady))} onClick={async () => {
      setBusy(true); setError(null)
      try { if (await run(() => laagService.importBackup(incoming, mode))) { setIncoming(null); setMessage('Backup restored successfully. All records are saved locally.') } }
      catch (err) { setError(errorMessage(err)) }
      finally { setBusy(false) }
    }}><Upload />{busy ? 'Restoring...' : 'Restore backup'}</Button></div></Modal>}
  </>
}
