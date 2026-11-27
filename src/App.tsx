import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './Icons'
import { CaptureIllustration, EmptyIllustration } from './Illustrations'
import Editor from './Editor'
import ExportDialog from './ExportDialog'
import { Dialog } from './Dialog'
import { listArticles, newArticle, type Article } from './data'
import { registerOffline } from './offline'

function ArticleRow({ article, open }: {article: Article; open: () => void}) {
  const [url, setUrl] = useState('')
  const firstPhoto = article.photos[0]
  useEffect(() => {
    if (!firstPhoto) { setUrl(''); return }
    const next = URL.createObjectURL(firstPhoto)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [firstPhoto])
  return <li><button type="button" className="article-row" onClick={open}>
    <span className="thumb">{url ? <img src={url} alt="" loading="lazy"/> : <Icon name="box" size={25}/>}</span>
    <span className="row-text"><strong>{article.title}</strong><small>
      {new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(article.createdAt))}
      <span>·</span>{article.photos.length} {article.photos.length === 1 ? 'Foto' : 'Fotos'}
      {article.audio && <><span>·</span><Icon name="mic" size={14}/><span className="visually-hidden">Mit Sprachnotiz</span></>}
    </small></span>
    <Icon className="row-next" name="next" size={18}/>
  </button></li>
}

function Stat({ icon, value, label, tone }: {icon: string; value: number; label: string; tone: string}) {
  return <div className={'stat ' + tone}>
    <span className="stat-icon"><Icon name={icon} size={23}/></span>
    <div className="stat-text"><strong>{value}</strong><span>{label}</span></div>
  </div>
}

export default function App() {
  const [articles, setArticles] = useState<Article[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [edit, setEdit] = useState<Article | null>(null)
  const [dialog, setDialog] = useState<'export' | 'help' | null>(null)
  const [notice, setNotice] = useState('')
  const [offlineReady, setOfflineReady] = useState(false)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const result = await listArticles()
      if (current === sequence.current) { setArticles(result); setError('') }
    } catch {
      if (current === sequence.current) setError('Deine Sammlung konnte nicht geladen werden. Prüfe den lokalen Speicher und versuche es erneut.')
    } finally { if (current === sequence.current) setLoading(false) }
  }, [])
  useEffect(() => {
    void refresh()
    void registerOffline().then(setOfflineReady)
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
  function openEditor(article: Article | null) {
    setEdit(article)
    setNotice('')
    window.scrollTo(0, 0)
  }
  function returnHome(message: string) {
    openEditor(null)
    setNotice(message)
    void refresh()
  }

  return <>
    <header className="topbar"><div className="wrap topbar-inner">
      <div className="brand"><span className="brand-mark"><Icon name="box" size={26}/></span><span>Anzeigenerfassung</span></div>
      <span className="local-pill"><i/>Lokaler Speicher</span>
    </div></header>
    {edit ? <main><Editor key={edit.id} article={edit} onClose={() => returnHome('')}
      onSaved={() => returnHome('Artikel gespeichert.')} onDeleted={() => returnHome('Artikel gelöscht.')}/></main>
    : <main className="wrap dashboard">
      <section className="hero" aria-labelledby="hero-title">
        <CaptureIllustration/>
        <div className="hero-copy">
          <h1 id="hero-title">Artikel erfassen<span>.</span></h1>
          <p>Sammle Arbeitstitel, Fotos und Sprachnotizen für deine Anzeigen.</p>
          <button className="primary create-button" onClick={() => openEditor(newArticle())}><Icon name="plus" size={20}/> Anzeige erstellen</button>
        </div>
      </section>
      <div className="stats" aria-label="Deine Sammlung in Zahlen">
        <Stat icon="box" tone="sage" value={articles.length} label="Artikel"/>
        <Stat icon="image" tone="sand" value={articles.reduce((sum, article) => sum + article.photos.length, 0)} label="Fotos"/>
        <Stat icon="mic" tone="lilac" value={articles.filter(article => article.audio).length} label="Sprachnotizen"/>
      </div>
      <section className="collection" aria-labelledby="collection-title">
        <div className="collection-heading">
          <h2 id="collection-title">Meine Artikel</h2>
          <button className="secondary export-button" disabled={!articles.length || loading || !!error} onClick={() => setDialog('export')}><Icon name="download" size={17}/> ZIP exportieren</button>
        </div>
        {error ? <div className="error" role="alert">{error} <button className="plain" onClick={refresh}>Erneut versuchen</button></div>
        : loading ? <div className="empty" role="status">Sammlung wird geladen …</div>
        : articles.length === 0 ? <div className="empty">
          <EmptyIllustration/>
          <h3>Noch keine Artikel</h3>
          <p>Deine erfassten Artikel erscheinen hier.</p>
        </div> : <ul className="article-list">{articles.map(article => <ArticleRow key={article.id} article={article} open={() => openEditor(article)}/>)}</ul>}
      </section>
      <footer className="footer">
        <span><Icon name="shield" size={16}/> Deine Daten bleiben auf diesem Gerät.</span>
        <div>{offlineReady && <span className="ready"><Icon name="check" size={14}/> Offline bereit</span>}
          <button className="help-button" onClick={() => setDialog('help')}><Icon name="help" size={16}/> Anleitung</button></div>
      </footer>
    </main>}
    {notice && <div role="status" className="toast"><Icon name="check" size={18}/>{notice}</div>}
    {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} onCleaned={(count, exported) => {
      setDialog(null)
      returnHome(count === exported ? `${count} Artikel gelöscht.` : `${count} von ${exported} exportierten Artikeln gelöscht. Geänderte Artikel wurden behalten.`)
    }}/>}
    {dialog === 'help' && <Dialog title="Auf dem iPhone installieren" onClose={() => setDialog(null)}>
      <ol className="help-steps">
        <li>Öffne die App in Safari und tippe auf <strong>Teilen</strong>.</li>
        <li>Wähle <strong>Zum Home-Bildschirm</strong> und dann <strong>Hinzufügen</strong>.</li>
        <li>Starte die App über ihr Symbol einmal online. Sobald <strong>Offline bereit</strong> erscheint, kannst du sie ohne Internet nutzen.</li>
      </ol>
      <p className="help-tip"><Icon name="archive" size={20}/>Sichere deine Artikel regelmäßig mit „ZIP exportieren“. Das Löschen der Websitedaten entfernt auch die lokal gespeicherten Artikel.</p>
      <button className="primary full-width" onClick={() => setDialog(null)}>Verstanden</button>
    </Dialog>}
  </>
}
