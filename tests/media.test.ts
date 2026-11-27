// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { photoDimensions, resizePhoto, startVoiceCapture } from '../src/media';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Fotoverarbeitung', () => {
  it.each([
    [4032, 3024, 2048, 1536],
    [3024, 4032, 1536, 2048],
    [200, 100, 200, 100],
    [9999, 1, 2048, 1],
  ])('berechnet die JPEG-Größe für %s × %s', (width, height, outWidth, outHeight) => {
    expect(photoDimensions(width, height)).toEqual({ width: outWidth, height: outHeight });
  });

  it('weist unlesbare Abmessungen zurück', () => {
    expect(() => photoDimensions(0, 600)).toThrow();
    expect(() => photoDimensions(100, Infinity)).toThrow();
  });

  function imageSource(success: boolean) {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:foto', revokeObjectURL });
    vi.stubGlobal('Image', class {
      naturalWidth = 4032;
      naturalHeight = 3024;
      onload?: () => void;
      onerror?: () => void;
      set src(_value: string) { queueMicrotask(() => success ? this.onload?.() : this.onerror?.()); }
    });
    return revokeObjectURL;
  }

  it('zeichnet proportional und exportiert JPEG statt der ursprünglichen Kameradatei', async () => {
    const revoke = imageSource(true);
    const jpeg = new Blob(['komprimiert'], { type: 'image/jpeg' });
    const context = { fillRect: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback) {
      expect([this.width, this.height]).toEqual([2048, 1536]);
      callback(jpeg);
    });
    const photo = await resizePhoto(new File(['Original'], 'kamera.heic', { type: 'image/heic' }));
    expect(photo).toBe(jpeg);
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2048, 1536);
    expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', expect.any(Number));
    expect(revoke).toHaveBeenCalledWith('blob:foto');
  });

  it('gibt die temporäre Bild-URL auch bei einem Dekodierfehler frei', async () => {
    const revoke = imageSource(false);
    await expect(resizePhoto(new File([], 'defekt.jpg'))).rejects.toThrow();
    expect(revoke).toHaveBeenCalledWith('blob:foto');
  });
});

describe('Sprachaufnahme', () => {
  function audioDevice() {
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] };
    const getUserMedia = vi.fn(async () => stream);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    let active!: Recorder;
    class Recorder {
      static isTypeSupported = (type: string) => type === 'audio/mp4';
      state = 'inactive';
      mimeType: string;
      onstop?: () => void;
      ondataavailable?: (event: { data: Blob }) => void;
      onerror?: () => void;
      constructor(_stream: unknown, options: { mimeType: string }) {
        this.mimeType = options.mimeType;
        active = this;
      }
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        queueMicrotask(() => this.onstop?.());
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder);
    return { getUserMedia, track, stream, get active() { return active; } };
  }

  it('verwendet das unterstützte MP4-Format und übernimmt alle Audiostücke', async () => {
    const device = audioDevice();
    const done = vi.fn();
    const failure = vi.fn();
    const capture = await startVoiceCapture(new AbortController().signal, done, failure);
    expect(device.getUserMedia).toHaveBeenCalledWith({ audio: true });
    device.active.ondataavailable?.({ data: new Blob(['eins']) });
    device.active.ondataavailable?.({ data: new Blob(['zwei']) });
    capture.stop();
    await Promise.resolve();
    expect(done).toHaveBeenCalledWith(expect.objectContaining({ size: 8, type: 'audio/mp4' }));
    expect(failure).not.toHaveBeenCalled();
    expect(device.track.stop).toHaveBeenCalledOnce();
  });

  it('beendet ein verspätet zugelassenes Mikrofon nach Abbruch', async () => {
    const device = audioDevice();
    const permission = new AbortController();
    const pending = startVoiceCapture(permission.signal, vi.fn(), vi.fn());
    permission.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(device.track.stop).toHaveBeenCalledOnce();
  });

  it('verwirft die laufende Aufnahme beim Verlassen des Editors', async () => {
    const device = audioDevice();
    const permission = new AbortController();
    const done = vi.fn();
    const failure = vi.fn();
    await startVoiceCapture(permission.signal, done, failure);
    device.active.ondataavailable?.({ data: new Blob(['Ton']) });
    permission.abort();
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(device.track.stop).toHaveBeenCalledOnce();
  });

  it('speichert bei einem Gerätefehler keine unvollständige Aufnahme', async () => {
    const device = audioDevice();
    const done = vi.fn();
    const failure = vi.fn();
    await startVoiceCapture(new AbortController().signal, done, failure);
    device.active.onerror?.();
    device.active.onstop?.();
    expect(failure).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
    expect(device.track.stop).toHaveBeenCalledOnce();
  });
});
