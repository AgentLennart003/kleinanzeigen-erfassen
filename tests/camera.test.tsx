// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Camera from '../src/Camera';

let root: Root;
let host: HTMLDivElement;
let onPhoto: ReturnType<typeof vi.fn<(photo: Blob) => void>>;
let onClose: ReturnType<typeof vi.fn<() => void>>;
let track: EventTarget & { stop: ReturnType<typeof vi.fn> };
let stream: MediaStream;
let getUserMedia: ReturnType<typeof vi.fn<() => Promise<MediaStream>>>;
let revoke: ReturnType<typeof vi.fn>;
let jpeg: Blob;
let dimensions: number[][];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.assign(HTMLDialogElement.prototype, { showModal: vi.fn(), close: vi.fn() });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(4096);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(2304);
  revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:foto', revokeObjectURL: revoke });
  track = Object.assign(new EventTarget(), { stop: vi.fn() });
  stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  getUserMedia = vi.fn(async () => stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  jpeg = new Blob(['jpeg'], { type: 'image/jpeg' });
  dimensions = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(), fillRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback, format) {
    expect(format).toBe('image/jpeg');
    dimensions.push([this.width, this.height]);
    callback(jpeg);
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  onPhoto = vi.fn();
  onClose = vi.fn();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open() {
  await act(async () => root.render(<Camera onPhoto={onPhoto} onClose={onClose} />));
}
function button(name: string) {
  const found = [...document.querySelectorAll('button')].find(element =>
    element.getAttribute('aria-label') === name || element.textContent?.trim() === name);
  if (!found) throw new Error('Schaltfläche fehlt: ' + name);
  return found;
}
async function click(name: string) { await act(async () => button(name).click()); }

it('bestätigt Fotos einzeln, wiederholt verworfene Aufnahmen und behält den Sucher für Folgebilder', async () => {
  await open();
  expect(getUserMedia).toHaveBeenCalledWith({
    audio: false, video: expect.objectContaining({ facingMode: { ideal: 'environment' } }),
  });
  expect(document.querySelector('video')!.playsInline).toBe(true);
  await click('Foto auslösen');
  expect(document.querySelector('.camera-still img')).toBeTruthy();
  expect(onPhoto).not.toHaveBeenCalled();
  await click('Wiederholen');
  expect(revoke).toHaveBeenCalledTimes(1);
  expect(onPhoto).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++) {
    await click('Foto auslösen');
    await click('Foto benutzen');
    expect(button('Foto auslösen').disabled).toBe(false);
  }
  expect(onPhoto.mock.calls).toEqual([[jpeg], [jpeg]]);
  expect(dimensions).toEqual([[2048, 1152], [2048, 1152], [2048, 1152]]);
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  await click('Fertig');
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => root.render(null));
  expect(track.stop).toHaveBeenCalledTimes(1);
  expect(revoke).toHaveBeenCalledTimes(3);
});

it('nutzt bei verweigerter Berechtigung die native Kamera und komprimiert deren bestätigtes Foto', async () => {
  getUserMedia.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
  vi.stubGlobal('Image', class {
    naturalWidth = 1200;
    naturalHeight = 2400;
    onload?: () => void;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
  });
  await open();
  expect(document.querySelector('[role=status]')?.textContent).toContain('nicht erlaubt');
  const input = document.querySelector<HTMLInputElement>('input[capture=environment]')!;
  const nativeChooser = vi.spyOn(input, 'click');
  await click('Systemkamera öffnen');
  expect(nativeChooser).toHaveBeenCalledTimes(1);
  Object.defineProperty(input, 'files', { value: [new File(['Bild'], 'Foto.jpg', { type: 'image/jpeg' })] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(onPhoto).not.toHaveBeenCalled();
  await click('Foto benutzen');
  expect(dimensions).toEqual([[1024, 2048]]);
  expect(onPhoto).toHaveBeenCalledWith(jpeg);
  expect(button('Systemkamera öffnen')).toBeTruthy();
});

it('stoppt verspätet zugelassene Kameraspuren nach dem Verlassen', async () => {
  let resolveCamera!: (value: MediaStream) => void;
  getUserMedia.mockReturnValueOnce(new Promise(resolve => { resolveCamera = resolve; }));
  await open();
  expect(button('Foto auslösen').disabled).toBe(true);
  await act(async () => root.render(null));
  await act(async () => resolveCamera(stream));
  expect(track.stop).toHaveBeenCalledOnce();
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});

it('gibt die Kamera im Hintergrund frei und startet sie beim Zurückkehren erneut', async () => {
  await open();
  const visible = vi.spyOn(document, 'hidden', 'get');
  visible.mockReturnValue(true);
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(track.stop).toHaveBeenCalledTimes(1);
  expect(button('Foto auslösen').disabled).toBe(true);
  visible.mockReturnValue(false);
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(getUserMedia).toHaveBeenCalledTimes(2);
  expect(button('Foto auslösen').disabled).toBe(false);
});

it('erhält das Vorschaubild bei Geräteverlust und wechselt danach zur Systemkamera', async () => {
  await open();
  await click('Foto auslösen');
  await act(async () => { track.dispatchEvent(new Event('ended')); });
  await click('Foto benutzen');
  expect(onPhoto).toHaveBeenCalledWith(jpeg);
  expect(track.stop).toHaveBeenCalledTimes(1);
  expect(button('Systemkamera öffnen')).toBeTruthy();
});
