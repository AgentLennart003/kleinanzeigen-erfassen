export function photoDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('Dieses Foto hat keine gültige Bildgröße.');
  }
  const scale = Math.min(1, 2048 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function encodePhoto(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const dimensions = photoDimensions(width, height);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Das Foto konnte nicht verarbeitet werden.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob?.size) resolve(blob);
        else reject(new Error('Das Foto konnte nicht als JPEG gespeichert werden.'));
      }, 'image/jpeg', 0.86);
    });
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function resizePhoto(file: File): Promise<Blob> {
  // Use the browser's image decoder, including its handling of camera orientation.
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Dieses Bildformat lässt sich nicht öffnen.'));
      image.src = url;
    });
    return await encodePhoto(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  return encodePhoto(video, video.videoWidth, video.videoHeight);
}

export type VoiceCapture = { stop: () => void };

export async function startVoiceCapture(
  signal: AbortSignal,
  onComplete: (audio: Blob) => void,
  onError: (message: string) => void,
): Promise<VoiceCapture> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Die Sprachaufnahme benötigt Mikrofonzugriff. Öffne die App über HTTPS in Safari.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach(track => track.stop());
  if (signal.aborted) {
    release();
    throw new DOMException('Aufnahme abgebrochen.', 'AbortError');
  }

  try {
    const preferred = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
      .find(type => MediaRecorder.isTypeSupported?.(type));
    const recorder = preferred
      ? new MediaRecorder(stream, { mimeType: preferred })
      : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let finished = false;
    function finish() {
      if (finished) return false;
      finished = true;
      signal.removeEventListener('abort', discard);
      release();
      return true;
    }
    function stop() {
      if (recorder.state !== 'inactive') recorder.stop();
    }
    function discard() {
      stop();
      finish();
    }
    recorder.ondataavailable = event => {
      if (!finished && event.data.size) chunks.push(event.data);
    };
    recorder.onstop = () => {
      if (!finish() || signal.aborted) return;
      if (chunks.length) {
        onComplete(new Blob(chunks, { type: recorder.mimeType || chunks[0].type }));
      } else {
        onError('Die Aufnahme enthält keinen Ton. Bitte nimm sie erneut auf.');
      }
    };
    recorder.onerror = () => {
      if (finish() && !signal.aborted) onError('Die Sprachaufnahme wurde unterbrochen. Bitte versuche es erneut.');
    };
    recorder.start();
    signal.addEventListener('abort', discard, { once: true });
    return { stop };
  } catch (error) {
    release();
    throw error;
  }
}
