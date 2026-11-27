import { useEffect, useState } from 'react'
import { Dialog } from './Dialog'
import { Icon } from './Icons'
import { deleteExportedArticles, listArticles } from './data'
import { createExport, type ArticleExport } from './export'

function canShare(file: File): boolean {
  try { return typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true }
  catch { return false }
}

export default function ExportDialog({ onClose, onCleaned }: {
  onClose: () => void; onCleaned: (count: number, exported: number) => void
}) {
  const [archive, setArchive] = useState<ArticleExport | null>(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [handedOff, setHandedOff] = useState(false)
  const [verified, setVerified] = useState(false)
  useEffect(() => {
    let alive = true
    let objectUrl: string | undefined
    listArticles().then(createExport).then(result => {
      if (!alive) return
      objectUrl = URL.createObjectURL(result.file)
      setUrl(objectUrl)
      setArchive(result)
    }).catch(cause => {
      if (alive) setError(cause instanceof Error ? cause.message : 'Das ZIP konnte nicht erstellt werden.')
    })
    return () => {
      alive = false
      // Allow a download or the iOS file preview to finish opening.
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl!), 60_000)
    }
  }, [])

  async function share() {
    if (!archive) return
    setError('')
    setBusy(true)
    try {
      // Keep the native share call inside the tap; the file is already built.
      await navigator.share({ files: [archive.file] })
      setHandedOff(true)
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) {
        setError('Teilen ist hier nicht möglich. Du kannst die ZIP-Datei herunterladen.')
      }
    } finally { setBusy(false) }
  }

  async function clean() {
    if (!archive || !verified || !handedOff || busy) return
    setBusy(true)
    setError('')
    try {
      const count = await deleteExportedArticles(archive.refs)
      onCleaned(count, archive.refs.length)
    } catch {
      setError('Die Artikel konnten nicht gelöscht werden. Versuche es erneut.')
      setBusy(false)
    }
  }
  const sharesFiles = !!archive && canShare(archive.file)
  return <Dialog title={handedOff ? 'Export überprüfen' : 'Sammlung exportieren'} onClose={onClose} busy={busy}>
    {archive && <div className="archive-preview">
      <span className="archive-icon"><Icon name="archive" size={25}/></span>
      <div><strong>{archive.file.name}</strong><small>{archive.refs.length} Artikel · {new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(archive.file.size < 1_000_000 ? archive.file.size / 1000 : archive.file.size / 1_000_000)} {archive.file.size < 1_000_000 ? 'kB' : 'MB'}</small></div>
    </div>}
    {!archive && !error && <p role="status">ZIP-Datei wird erstellt …</p>}
    {archive && !handedOff && <p>{sharesFiles ? 'Wähle OneDrive im Teilen-Menü oder lade die ZIP-Datei herunter.' : 'Lade die ZIP-Datei herunter. In der Dateien-App kannst du sie nach OneDrive verschieben.'}</p>}
    {handedOff && <p>Öffne die ZIP-Datei am Speicherort und prüfe, ob alle Artikel enthalten sind.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {archive && <div className="dialog-actions">
      {sharesFiles && <button className="primary" onClick={share} disabled={busy}><Icon name="share"/> ZIP teilen</button>}
      <a className={sharesFiles || handedOff ? 'secondary' : 'primary'} href={url} download={archive.file.name}
        onClick={() => { setError(''); setHandedOff(true) }}><Icon name="download"/> ZIP herunterladen</a>
    </div>}
    {handedOff && <div className="cleanup">
      <label><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} disabled={busy}/><span>Ich habe den Export geprüft und erfolgreich gesichert.</span></label>
      <button className="danger" disabled={!verified || busy} onClick={clean}><Icon name="trash" size={18}/> Exportierte Artikel löschen</button>
      <button className="plain" disabled={busy} onClick={onClose}>Artikel behalten</button>
    </div>}
  </Dialog>
}
