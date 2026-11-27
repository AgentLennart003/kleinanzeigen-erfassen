import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icons'
import Editor from './Editor'
import ExportDialog from './ExportDialog'
import { Dialog } from './Dialog'
import { getArticle, listArticleSummaries, newArticle, type Article, type ArticleSummary } from './data'
import { registerOffline } from './offline'

function Guide({ onClose }: { onClose: () => void }) {
  return <Dialog title="Kurzanleitung" onClose={onClose}>
    <ol className="guide">
      <li><strong>Artikel erfassen</strong><p>Gib einen Arbeitstitel ein, ergänze Fotos und Sprachnachrichten und tippe auf „Artikel speichern“. Zum Bearbeiten tippst du auf den Titel in der Liste.</p></li>
      <li><strong>In OneDrive sichern</strong><p>Lade unter „Anzeigen exportieren“ das ZIP herunter. Verschiebe es in der Dateien-App nach OneDrive oder wähle OneDrive über „ZIP teilen“. Prüfe das ZIP am Ziel, bevor du die Artikel löschst.</p></li>
      <li><strong>Mit Codex weiterarbeiten</strong><p>Entpacke das ZIP am Computer und öffne den Ordner in Codex. Bitte um einen Anzeigenentwurf je Artikel, auf Grundlage der Arbeitstitel, Fotos und Sprachnachrichten.</p></li>
    </ol>
    <details className="download-tip"><summary>Downloadordner auf dem iPhone</summary><p>Unter „Einstellungen → Apps → Safari → Downloads“ legst du den Standardordner für Safari fest. Wähle einen der von iOS angebotenen Speicherorte. Du kannst das ZIP später in der Dateien-App verschieben.</p></details>
  </Dialog>
}

export default function App() {
  const [articles, setArticles] = useState<ArticleSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [edit, setEdit] = useState<Article | null>(null)
  const [dialog, setDialog] = useState<'export' | 'help' | null>(null)
  const [notice, setNotice] = useState('')
  const sequence = useRef(0)
  const pendingOpen = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const result = await listArticleSummaries()
      if (current === sequence.current) { setArticles(result); setError('') }
    } catch (cause) {
      if (current === sequence.current) setError(cause instanceof Error && cause.name === 'Error'
        ? cause.message : 'Deine Artikel konnten nicht geladen werden.')
    } finally { if (current === sequence.current) setLoading(false) }
  }, [])
  useEffect(() => {
    void refresh()
    void registerOffline()
    function onVisible() { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onVisible)
    }
  }, [refresh])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(timer)
  }, [notice])
  function openEditor(article: Article) {
    ++pendingOpen.current
    setEdit(article)
    setNotice('')
    window.scrollTo(0, 0)
  }
  async function openSaved(id: string) {
    const request = ++pendingOpen.current
    try {
      const article = await getArticle(id)
      if (request !== pendingOpen.current) return
      if (article) openEditor(article)
      else {
        setNotice('Dieser Artikel wurde inzwischen gelöscht.')
        void refresh()
      }
    } catch {
      if (request === pendingOpen.current) setNotice('Der Artikel konnte nicht geöffnet werden. Bitte erneut versuchen.')
    }
  }
  function returnHome(message: string) {
    setEdit(null)
    setNotice(message)
    window.scrollTo(0, 0)
    void refresh()
  }
  return <>
    <header className="topbar"><div className="wrap topbar-inner">
      <div className="brand"><span className="brand-mark"><Icon name="box" size={22}/></span>Anzeigenerfassung</div>
      <button className="info-button" aria-label="Kurzanleitung öffnen" onClick={() => setDialog('help')}><Icon name="info" size={20}/></button>
    </div></header>
    {edit ? <main><Editor key={edit.id} article={edit} onClose={() => returnHome('')}
      onSaved={() => returnHome('Artikel gespeichert.')} onDeleted={() => returnHome('Artikel gelöscht.')}/></main>
    : <main className="wrap dashboard" aria-label="Artikelerfassung">
      <button className="primary create-button" onClick={() => openEditor(newArticle())}><Icon name="plus" size={23}/>Anzeige erstellen</button>
      {error ? <div className="error" role="alert">{error} <button className="plain" onClick={refresh}>Erneut versuchen</button></div>
        : <h1 className="article-count" aria-live="polite">
          <span>{loading ? '…' : articles.length}</span> {articles.length === 1 ? 'erfasster Artikel' : 'erfasste Artikel'}
        </h1>}
      <button className="secondary export-button" disabled={!articles.length || loading || !!error}
        onClick={() => setDialog('export')}><Icon name="download" size={19}/>Anzeigen exportieren</button>
      {articles.length > 0 && <ul className="article-list" aria-label="Arbeitstitel">
        {articles.map(article => <li key={article.id}>
          <button type="button" className="article-row" onClick={() => void openSaved(article.id)}>
            <span>{article.title}</span><Icon name="next" size={16}/>
          </button>
        </li>)}
      </ul>}
    </main>}
    {notice && <div role="status" className="toast">{notice}</div>}
    {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} onCleaned={(count, exported) => {
      setDialog(null)
      returnHome(count === exported ? `${count} Artikel gelöscht.` : `${count} von ${exported} exportierten Artikeln gelöscht. Geänderte Artikel wurden behalten.`)
    }}/>}
    {dialog === 'help' && <Guide onClose={() => setDialog(null)}/>}
  </>
}
