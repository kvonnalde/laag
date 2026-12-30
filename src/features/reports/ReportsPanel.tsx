import { useState } from 'react'
import { Download, FileText, Share2, Users, UserRound } from 'lucide-react'
import { useTrip } from '../../hooks/useTrip'
import { errorMessage, useLaagStore } from '../../stores/useLaagStore'
import { buildReport, generatePdf } from '../../services/reportService'
import { safeFileName, saveFile, shareFile } from '../../services/fileService'
import { Card } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { Field, FormError } from '../../components/common'

export function ReportsPanel({ tripId }: { tripId: string }) {
  const { trip, participants } = useTrip(tripId)
  const data = useLaagStore(s => s.data)
  const [person, setPerson] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  if (!trip) return null
  async function exportReport(individual: boolean, share: boolean) {
    if (!trip) return
    setBusy(true); setError(null); setMessage('')
    try {
      const blob = await generatePdf(buildReport(data, trip, individual ? person : undefined))
      const filename = `${safeFileName(trip.name)}-${individual ? safeFileName(participants.find(p => p.id === person)!.name) : 'complete-statement'}.pdf`
      setMessage(await (share ? shareFile(blob, filename) : saveFile(blob, filename)))
    } catch (err) { setError(errorMessage(err)) }
    finally { setBusy(false) }
  }
  return <><div className="section-heading"><div><h2>A clear picture, on paper</h2><p className="muted">Locally generated PDFs, ready to download or share.</p></div></div><div className="two-columns"><Card className="report-card panel"><span className="stat-icon"><Users /></span><h3>Complete trip statement</h3><p className="muted">The whole adventure: budget, expenses, contributions, assigned shares, outstanding balances and payment history.</p><ul className="report-checklist"><li>Trip details and participant list</li><li>Category breakdown and budget summary</li><li>Settlements and actual payment statuses</li></ul><div className="inline-actions"><Button disabled={busy} onClick={() => exportReport(false, false)}><Download />Download PDF</Button><Button disabled={busy} variant="outline" onClick={() => exportReport(false, true)}><Share2 />Share</Button></div></Card>
    <Card className="report-card panel"><span className="stat-icon mint"><UserRound /></span><h3>Individual participant statement</h3><p className="muted">A personal financial summary with shared expenses, contributions, money owed or receivable, and payment history.</p><Field label="Participant"><select value={person} onChange={e => setPerson(e.target.value)}><option value="">Choose a participant</option>{participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><div className="inline-actions"><Button disabled={busy || !person} onClick={() => exportReport(true, false)}><Download />Download individual PDF</Button><Button disabled={busy || !person} variant="outline" onClick={() => exportReport(true, true)}><Share2 />Share</Button></div></Card></div><FormError error={error} />{message && <p role="status" className="notice success">{message}</p>}{busy && <p role="status" className="notice info">Generating your statement locally...</p>}<p className="privacy-footer"><FileText size={18} />No data is sent to a server. Unsupported browser sharing downloads the file instead.</p></>
}
