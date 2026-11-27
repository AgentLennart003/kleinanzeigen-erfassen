// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Editor from '../src/Editor';
import { deleteArticle, saveArticle, type Article } from '../src/data';
import { resizePhoto, startVoiceCapture } from '../src/media';

vi.mock('../src/data', () => ({ deleteArticle: vi.fn(), saveArticle: vi.fn() }));
vi.mock('../src/media', () => ({ resizePhoto: vi.fn(), startVoiceCapture: vi.fn() }));

let host: HTMLDivElement;
let root: Root;
const original: Article = {
  id: 'artikel-1', revision: 1, title: 'Lampe', createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z', photos: [], audio: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:vorschau'), revokeObjectURL: vi.fn() });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(article = original) {
  const onSaved = vi.fn();
  const onDeleted = vi.fn();
  const onClose = vi.fn();
  await act(async () => {
    root.render(<Editor article={article} onSaved={onSaved} onDeleted={onDeleted} onClose={onClose} />);
  });
  return { onSaved, onDeleted, onClose };
}
function button(text: string) {
  const element = Array.from(host.querySelectorAll('button')).find(item => item.textContent?.trim() === text);
  if (!element) throw new Error('Schaltfläche fehlt: ' + text);
  return element;
}
const click = (text: string) => act(async () => { button(text).click(); });

it('behält Formularwerte nach einem Speicherfehler für einen erneuten Versuch', async () => {
  const { onSaved } = await open({ ...original, revision: 0, title: '' });
  await click('Artikel speichern');
  expect(saveArticle).not.toHaveBeenCalled();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Arbeitstitel');
  const input = host.querySelector<HTMLInputElement>('#article-title')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '  Teekanne  ');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  vi.mocked(saveArticle).mockRejectedValueOnce(new Error('Speicher voll'));
  await click('Artikel speichern');
  expect(host.querySelector('[role=alert]')?.textContent).toBe('Speicher voll');
  expect(input.value).toBe('  Teekanne  ');
  vi.mocked(saveArticle).mockResolvedValueOnce({ ...original, title: 'Teekanne' });
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Teekanne', revision: 0 }));
  expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ title: 'Teekanne', revision: 1 }));
});

it('behält lesbare Fotos aus einer gemischten Auswahl und zeigt fehlgeschlagene Dateinamen', async () => {
  await open();
  const goodPhoto = new Blob(['Foto'], { type: 'image/jpeg' });
  vi.mocked(resizePhoto).mockResolvedValueOnce(goodPhoto).mockRejectedValueOnce(new Error('defekt'));
  const files = [new File([], 'lesbar.jpg'), new File([], 'defekt.heic')];
  const gallery = host.querySelector<HTMLInputElement>('input[multiple]')!;
  Object.defineProperty(gallery, 'files', { value: files });
  await act(async () => { gallery.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(resizePhoto).toHaveBeenCalledTimes(2);
  expect(host.querySelectorAll('.editor-photo img')).toHaveLength(1);
  expect(host.querySelector('[role=alert]')?.textContent).toContain('defekt.heic');
  vi.mocked(saveArticle).mockResolvedValue({ ...original, photos: [goodPhoto] });
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenCalledWith(expect.objectContaining({ photos: [goodPhoto] }));
});

it('behält die vorige Sprachaufnahme bei einem Fehler und ersetzt sie nach erfolgreicher Neuaufnahme', async () => {
  const first = new Blob(['erste Aufnahme'], { type: 'audio/mp4' });
  const second = new Blob(['neue Aufnahme'], { type: 'audio/mp4' });
  await open({ ...original, audio: first });
  vi.mocked(startVoiceCapture).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))
    .mockImplementationOnce(async (_signal, complete) => ({ stop: () => complete(second) }));
  await click('Neu aufnehmen');
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Mikrofonzugriff');
  expect(host.querySelector('audio[controls]')).toBeTruthy();
  vi.mocked(saveArticle).mockResolvedValue(original);
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenLastCalledWith(expect.objectContaining({ audio: first }));
  await click('Neu aufnehmen');
  expect(button('Artikel speichern').disabled).toBe(true);
  await click('Aufnahme beenden');
  expect(host.querySelector('audio[controls]')).toBeTruthy();
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenLastCalledWith(expect.objectContaining({ audio: second }));
});

it('löscht erst nach Bestätigung und meldet eine veraltete Artikelversion', async () => {
  const { onDeleted } = await open();
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  await click('Artikel löschen');
  expect(deleteArticle).not.toHaveBeenCalled();
  vi.mocked(deleteArticle).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await click('Artikel löschen');
  expect(onDeleted).not.toHaveBeenCalled();
  expect(host.querySelector('[role=alert]')?.textContent).toContain('inzwischen geändert');
  await click('Artikel löschen');
  expect(onDeleted).toHaveBeenCalledOnce();
});
