import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons';
import { captureFrame, resizePhoto } from './media';
import './camera.css';

type CameraProps = { onPhoto: (photo: Blob) => void; onClose: () => void };
type FeedState = 'starting' | 'live' | 'native';

function PhotoReview({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return <div className="camera-still">{url && <img src={url} alt="Vorschau des aufgenommenen Fotos" />}</div>;
}

function cameraMessage(error: unknown) {
  if (error instanceof Error || error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Der Zugriff auf die Kamera wurde nicht erlaubt.';
    }
    if (error.name === 'NotFoundError') return 'Es wurde keine Kamera gefunden.';
  }
  return 'Die Livekamera ist gerade nicht verfügbar.';
}

export default function Camera({ onPhoto, onClose }: CameraProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const stopFeed = useRef<() => void>(() => {});
  const mounted = useRef(false);
  const [feed, setFeed] = useState<FeedState>('starting');
  const [preview, setPreview] = useState<Blob | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    const modal = dialog.current!;
    const previous = document.activeElement;
    modal.showModal();
    return () => {
      mounted.current = false;
      modal.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    const player = video.current!;
    let generation = 0;
    let stream: MediaStream | null = null;
    let native = false;

    function release() {
      generation++;
      if (stream) {
        for (const track of stream.getTracks()) {
          track.removeEventListener('ended', interrupted);
          track.stop();
        }
        stream = null;
      }
      player.srcObject = null;
    }
    function useNative() {
      native = true;
      release();
      setFeed('native');
    }
    function interrupted() {
      useNative();
      setError('Die Verbindung zur Kamera wurde unterbrochen.');
    }
    async function start() {
      const attempt = ++generation;
      setFeed('starting');
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Kamera nicht verfügbar');
        const camera = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2048 }, height: { ideal: 1536 } },
          audio: false,
        });
        if (generation !== attempt) {
          camera.getTracks().forEach(track => track.stop());
          return;
        }
        stream = camera;
        stream.getVideoTracks().forEach(track => track.addEventListener('ended', interrupted));
        player.srcObject = camera;
        await player.play();
        if (generation === attempt) setFeed('live');
      } catch (cause) {
        if (generation !== attempt) return;
        useNative();
        setError(cameraMessage(cause));
      }
    }
    function visibilityChanged() {
      if (native) return;
      if (document.hidden) { release(); setFeed('starting'); }
      else void start();
    }
    stopFeed.current = useNative;
    document.addEventListener('visibilitychange', visibilityChanged);
    player.addEventListener('error', interrupted);
    if (!document.hidden) void start();
    return () => {
      document.removeEventListener('visibilitychange', visibilityChanged);
      player.removeEventListener('error', interrupted);
      release();
    };
  }, []);

  async function prepare(source: File | HTMLVideoElement) {
    setProcessing(true);
    setError('');
    try {
      const blob = source instanceof File ? await resizePhoto(source) : await captureFrame(source);
      if (mounted.current) setPreview(blob);
    } catch {
      if (mounted.current) setError('Das Foto konnte nicht verarbeitet werden. Bitte versuche es erneut.');
    } finally {
      if (mounted.current) setProcessing(false);
    }
  }
  function openNative() {
    stopFeed.current();
    setError('');
    picker.current?.click();
  }
  function selectNative(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void prepare(file);
  }
  function retake() {
    setPreview(null);
    if (feed === 'native') openNative();
  }
  function accept() {
    if (!preview) return;
    onPhoto(preview);
    setPreview(null);
  }

  return createPortal(<dialog className="capture-camera" ref={dialog} aria-labelledby="camera-heading"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="camera-header">
      <h2 id="camera-heading">{preview ? 'Fotovorschau' : 'Kamera'}</h2>
      <button type="button" className="camera-done" onClick={onClose}>Fertig</button>
    </header>
    <div className="camera-view">
      <video ref={video} autoPlay playsInline muted aria-label="Livebild der Kamera" />
      {preview && <PhotoReview blob={preview} />}
      {!preview && (error || feed !== 'live' || processing) && <div className="camera-message">
        <span role="status">{processing ? 'Foto wird vorbereitet …' : error || (feed === 'starting' ? 'Kamera wird geöffnet …' : 'Systemkamera verwenden')}</span>
      </div>}
    </div>
    <div className={`camera-controls${!preview && feed !== 'native' ? ' camera-controls-live' : ''}`}>
      {preview ? <>
        <button type="button" className="camera-action" onClick={retake}><Icon name="refresh" size={19}/> Wiederholen</button>
        <button type="button" className="camera-action camera-use" onClick={accept}><Icon name="check" size={19}/> Foto benutzen</button>
      </> : <>
        {feed !== 'native' && <button type="button" className="camera-shutter" aria-label="Foto auslösen"
          disabled={feed !== 'live' || processing} onClick={() => { if (video.current) void prepare(video.current); }} />}
        <button type="button" className={feed === 'native' ? 'camera-action camera-use' : 'camera-alternative'} disabled={processing} onClick={openNative}>
          Systemkamera öffnen
        </button>
      </>}
    </div>
    <input ref={picker} type="file" accept="image/*" capture="environment" hidden onChange={selectNative} />
  </dialog>, document.body);
}
