// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Editor from '../src/Editor';
import { deleteArticle, saveArticle, type Article } from '../src/data';
import { resizePhoto, startVoiceCapture } from '../src/media';
import { readAudioDuration } from '../src/audioDuration';

vi.mock('../src/data', () => ({ deleteArticle: vi.fn(), saveArticle: vi.fn() }));
vi.mock('../src/media', () => ({ resizePhoto: vi.fn(), startVoiceCapture: vi.fn() }));
vi.mock('../src/audioDuration', async importOriginal => ({
  ...await importOriginal<typeof import('../src/audioDuration')>(), readAudioDuration: vi.fn(),
}));

let host: HTMLDivElement;
let root: Root;
const original: Article = {
  id: 'artikel-1', revision: 1, title: 'Lampe', notes: '', createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z', photos: [], recordings: [],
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

it('öffnet gespeicherte Notizen und schützt ungespeicherte Änderungen am Textfeld', async () => {
  const { onClose } = await open({ ...original, notes: 'Bisherige Notiz' });
  const field = host.querySelector<HTMLTextAreaElement>('#article-notes')!;
  expect(field.labels?.[0].textContent).toBe('Zusätzliche Informationen');
  expect(field.required).toBe(false);
  expect(field.value).toBe('Bisherige Notiz');
  const notes = 'Produktlinks\nhttps://example.org/1\nhttps://example.org/2';
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, notes);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  await click('Zur Übersicht');
  expect(onClose).not.toHaveBeenCalled();
  expect(field.value).toBe(notes);
  vi.mocked(saveArticle).mockResolvedValueOnce({ ...original, notes });
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenCalledWith(expect.objectContaining({ notes }));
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

it('behält bestehende Aufnahmen nach einem Mikrofonfehler und fügt weitere separat hinzu', async () => {
  const first = new Blob(['erste Aufnahme'], { type: 'audio/mp4' });
  const second = new Blob(['neue Aufnahme'], { type: 'audio/mp4' });
  const third = new Blob(['dritte Aufnahme'], { type: 'audio/mp4' });
  const oldClip = { id: 'alte-aufnahme', blob: first, durationSeconds: 12.2 };
  await open({ ...original, recordings: [oldClip] });
  vi.mocked(startVoiceCapture).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))
    .mockImplementationOnce(async (_signal, complete) => ({ stop: () => complete(second) }))
    .mockImplementationOnce(async (_signal, complete) => ({ stop: () => complete(third) }));
  await click('Aufnahme starten');
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Mikrofonzugriff');
  expect(host.querySelector('audio[controls]')).toBeNull();
  expect(host.querySelector('.recording-list')?.textContent).toContain('0:12');
  vi.mocked(saveArticle).mockResolvedValue(original);
  await click('Artikel speichern');
  expect(saveArticle).toHaveBeenLastCalledWith(expect.objectContaining({ recordings: [oldClip] }));
  await click('Aufnahme starten');
  expect(button('Artikel speichern').disabled).toBe(true);
  await click('Aufnahme beenden');
  await click('Aufnahme starten');
  await click('Aufnahme beenden');
  expect(host.querySelectorAll('.recording-list li')).toHaveLength(3);
  await click('Artikel speichern');
  const clips = vi.mocked(saveArticle).mock.lastCall![0].recordings;
  expect(clips.map(clip => clip.blob)).toEqual([first, second, third]);
  expect(new Set(clips.map(clip => clip.id)).size).toBe(3);
  expect(clips[1].durationSeconds).toBeGreaterThanOrEqual(0);
});

it('ermittelt die Dauer einer migrierten Aufnahme und entfernt sie nur nach Bestätigung', async () => {
  const clips = [
    { id: 'alt', blob: new Blob(['Sprache']), durationSeconds: null },
    { id: 'neu', blob: new Blob(['weitere Sprache']), durationSeconds: 2 },
  ];
  vi.mocked(readAudioDuration).mockResolvedValue(65.4);
  const { onClose } = await open({ ...original, recordings: clips });
  expect(host.querySelector('.recording-duration')?.textContent).toBe('1:05');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  await click('Zur Übersicht');
  expect(onClose).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  const remove = () => host.querySelector<HTMLButtonElement>('[aria-label="Aufnahme 1 löschen"]')!.click();
  await act(async () => remove());
  expect(host.querySelectorAll('.recording-list li')).toHaveLength(2);
  await act(async () => remove());
  expect(host.querySelectorAll('.recording-list li')).toHaveLength(1);
  expect(host.querySelector('.recording-list li')?.textContent).toContain('Aufnahme 1');
  vi.mocked(saveArticle).mockResolvedValue(original);
  await click('Artikel speichern');
  expect(vi.mocked(saveArticle).mock.lastCall![0].recordings).toEqual([clips[1]]);
});

it('spielt einzelne Zeilen über einen gemeinsamen Player und pausiert vor dem Aufnehmen', async () => {
  await open({ ...original, recordings: [1, 2].map(i => ({
    id: String(i), blob: new Blob([String(i)]), durationSeconds: i,
  })) });
  const player = host.querySelector('audio')!;
  let paused = true;
  Object.defineProperty(player, 'paused', { get: () => paused });
  const play = vi.spyOn(player, 'play').mockImplementation(async () => {
    paused = false;
    player.dispatchEvent(new Event('play'));
  });
  const pause = vi.spyOn(player, 'pause').mockImplementation(() => {
    paused = true;
    player.dispatchEvent(new Event('pause'));
  });
  const clickLabel = (name: string) => act(async () =>
    host.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!.click());
  await clickLabel('Aufnahme 1 abspielen');
  expect(play).toHaveBeenCalledTimes(1);
  await clickLabel('Aufnahme 1 pausieren');
  expect(pause).toHaveBeenCalledTimes(1);
  await clickLabel('Aufnahme 2 abspielen');
  expect(host.querySelector('[aria-label="Aufnahme 2 pausieren"]')).toBeTruthy();
  vi.mocked(startVoiceCapture).mockResolvedValue({ stop: vi.fn() });
  await click('Aufnahme starten');
  expect(paused).toBe(true);
  expect(host.querySelector('[aria-label="Aufnahme 2 pausieren"]')).toBeNull();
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
