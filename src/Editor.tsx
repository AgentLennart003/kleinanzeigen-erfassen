import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { deleteArticle, saveArticle, type Article } from './data';
import { Icon } from './Icons';
import { resizePhoto, startVoiceCapture, type VoiceCapture } from './media';
import './editor.css';

type EditorProps = {
  article: Article;
  onClose: () => void;
  onSaved: (saved: Article) => void;
  onDeleted: () => void;
};

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function PhotoPreview({ blob, index, disabled, remove }: {
  blob: Blob;
  index: number;
  disabled: boolean;
  remove: () => void;
}) {
  const url = useObjectUrl(blob);
  return (
    <li className="editor-photo">
      {url && <img src={url} alt={`Artikelfoto ${index + 1}`} />}
      <button type="button" onClick={remove} disabled={disabled} aria-label={`Foto ${index + 1} entfernen`}>
        <Icon name="close" size={16} />
      </button>
    </li>
  );
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error || error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') {
      return 'Der Gerätespeicher ist voll. Schaffe Speicherplatz und speichere die Anzeige erneut.';
    }
    if (error.name === 'Error' && error.message) return error.message;
  }
  return fallback;
}

function microphoneError(error: unknown) {
  if (error instanceof Error || error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Erlaube den Mikrofonzugriff in den Website-Einstellungen und versuche es erneut.';
    }
    if (error.name === 'NotFoundError') return 'Es wurde kein Mikrofon gefunden.';
    if (error.name === 'NotReadableError') return 'Das Mikrofon ist gerade nicht verfügbar.';
  }
  return errorMessage(error, 'Die Aufnahme konnte nicht gestartet werden.');
}

type RecordingState = 'idle' | 'requesting' | 'recording' | 'stopping';

export default function Editor({ article, onClose, onSaved, onDeleted }: EditorProps) {
  const [title, setTitle] = useState(article.title);
  const [photos, setPhotos] = useState(article.photos);
  const [audio, setAudio] = useState(article.audio);
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [photoProgress, setPhotoProgress] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<VoiceCapture | null>(null);
  const permission = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const audioUrl = useObjectUrl(audio);
  const editing = article.revision > 0;
  const mediaBusy = recordingState !== 'idle' || !!photoProgress;
  const dirty = title !== article.title || audio !== article.audio || photos.length !== article.photos.length
    || photos.some((photo, index) => article.photos[index] !== photo);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      permission.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!dirty && !mediaBusy) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, mediaBusy]);

  useEffect(() => {
    if (recordingState !== 'recording') return;
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [recordingState]);

  function goBack() {
    if ((!dirty && !mediaBusy) || window.confirm('Ungespeicherte Änderungen verwerfen?')) onClose();
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setError('');
    const failed: string[] = [];
    for (const [index, file] of files.entries()) {
      if (!mounted.current) return;
      setPhotoProgress(`Foto ${index + 1} von ${files.length} wird vorbereitet …`);
      try {
        const photo = await resizePhoto(file);
        if (mounted.current) setPhotos(current => [...current, photo]);
      } catch {
        failed.push(file.name);
      }
    }
    if (!mounted.current) return;
    setPhotoProgress('');
    if (failed.length) {
      setError(`Diese Fotos ließen sich nicht öffnen (${failed.join(', ')}). Versuche es mit einem JPEG- oder PNG-Bild.`);
    }
  }

  async function startRecording() {
    if (permission.current) return;
    setError('');
    setSeconds(0);
    setRecordingState('requesting');
    const controller = new AbortController();
    permission.current = controller;
    const finish = () => {
      permission.current = null;
      recorder.current = null;
      setRecordingState('idle');
    };
    try {
      const capture = await startVoiceCapture(controller.signal, blob => {
        setAudio(blob);
        finish();
      }, message => {
        setError(message);
        finish();
      });
      if (!controller.signal.aborted) {
        recorder.current = capture;
        setRecordingState('recording');
      }
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(microphoneError(cause));
      finish();
    }
  }

  function stopRecording() {
    if (recordingState === 'requesting') {
      permission.current?.abort();
      permission.current = null;
      setRecordingState('idle');
    } else if (recorder.current) {
      setRecordingState('stopping');
      recorder.current.stop();
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (working || mediaBusy) return;
    if (!title.trim()) {
      setError('Bitte gib einen Arbeitstitel ein.');
      titleInput.current?.focus();
      return;
    }
    setWorking(true);
    setError('');
    try {
      const saved = await saveArticle({ ...article, title: title.trim(), photos, audio });
      onSaved(saved);
    } catch (cause) {
      setError(errorMessage(cause, 'Speichern fehlgeschlagen. Prüfe den Gerätespeicher und versuche es erneut.'));
    } finally {
      if (mounted.current) setWorking(false);
    }
  }

  async function removeArticle() {
    if (!window.confirm(`„${article.title}“ mit allen Fotos und der Sprachaufnahme endgültig löschen?`)) return;
    setWorking(true);
    setError('');
    try {
      if (await deleteArticle(article)) onDeleted();
      else setError('Die Anzeige wurde inzwischen geändert oder gelöscht. Öffne die Übersicht erneut.');
    } catch (cause) {
      setError(errorMessage(cause, 'Die Anzeige konnte nicht gelöscht werden.'));
    } finally {
      if (mounted.current) setWorking(false);
    }
  }

  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <section className="article-editor" aria-labelledby="editor-heading">
      <button className="editor-back" type="button" onClick={goBack} disabled={working}>
        <Icon name="back" size={18} /> Zur Übersicht
      </button>
      <h1 id="editor-heading">{editing ? 'Anzeige bearbeiten' : 'Anzeige erstellen'}</h1>
      <form noValidate onSubmit={save}>
        <section className="editor-card">
          <label htmlFor="article-title" className="editor-section-heading">Arbeitstitel</label>
          <input ref={titleInput} id="article-title" className="editor-title-input" type="text"
            value={title} onChange={event => setTitle(event.target.value)} required disabled={working}
            placeholder="z. B. Schreibtischlampe" autoComplete="off" />
        </section>
        <section className="editor-card" aria-labelledby="photo-heading">
          <div className="editor-section-title">
            <h2 id="photo-heading" className="editor-section-heading">Fotos</h2>
            {photos.length > 0 && <span>{photos.length} {photos.length === 1 ? 'Foto' : 'Fotos'}</span>}
          </div>
          {photos.length > 0 && (
            <ul className="editor-photos">
              {photos.map((blob, index) =>
                <PhotoPreview key={index} blob={blob} index={index} disabled={working || !!photoProgress}
                  remove={() => setPhotos(current => current.filter((_, i) => i !== index))} />)}
            </ul>
          )}
          <div className="editor-photo-actions">
            <button type="button" className="editor-action" disabled={working || mediaBusy} onClick={() => camera.current?.click()}>
              <Icon name="camera" size={21} /> Foto aufnehmen
            </button>
            <button type="button" className="editor-action" disabled={working || mediaBusy} onClick={() => gallery.current?.click()}>
              <Icon name="image" size={21} /> Aus Galerie
            </button>
          </div>
          <input type="file" ref={camera} accept="image/*" capture="environment" hidden onChange={addPhotos} />
          <input type="file" ref={gallery} accept="image/*" multiple hidden onChange={addPhotos} />
          {photoProgress && <p className="editor-hint" role="status">{photoProgress}</p>}
        </section>
        <section className="editor-card" aria-labelledby="voice-heading">
          <h2 id="voice-heading" className="editor-section-heading">Sprachnachricht</h2>
          {audio && audioUrl && recordingState === 'idle' && (
            <audio controls src={audioUrl} preload="metadata" aria-label="Sprachnachricht anhören" />
          )}
          {recordingState === 'idle' ? (
            <button type="button" className="editor-action" onClick={startRecording} disabled={working || !!photoProgress}>
              <Icon name={audio ? 'refresh' : 'mic'} size={21} />
              {audio ? 'Neu aufnehmen' : 'Aufnahme starten'}
            </button>
          ) : (
            <div className="editor-recording">
              <span role="status">
                {recordingState === 'requesting' ? 'Mikrofon wird angefragt …' :
                  recordingState === 'stopping' ? 'Aufnahme wird verarbeitet …' :
                    <>Aufnahme läuft <span aria-hidden="true">· {elapsed}</span></>}
              </span>
              <button type="button" className="editor-action" disabled={recordingState === 'stopping'} onClick={stopRecording}>
                <Icon name={recordingState === 'requesting' ? 'close' : 'stop'} size={18} />
                {recordingState === 'requesting' ? 'Abbrechen' : 'Aufnahme beenden'}
              </button>
            </div>
          )}
        </section>
        {error && <div className="editor-error" role="alert">{error}</div>}
        <div className="editor-footer">
          <button type="submit" className="editor-save" disabled={working || mediaBusy}>
            <Icon name="check" size={20} /> {working ? 'Bitte warten …' : 'Artikel speichern'}
          </button>
          {editing && (
            <button type="button" className="editor-delete" disabled={working || mediaBusy} onClick={removeArticle}>
              <Icon name="trash" size={18} /> Artikel löschen
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
