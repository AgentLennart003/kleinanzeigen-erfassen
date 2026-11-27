import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteArticle, deleteExportedArticles, listArticles, newArticle, saveArticle } from '../src/data'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('lokale Artikelspeicherung', () => {
  it('speichert Foto- und Audiodaten über getrennte Datenbankverbindungen hinweg', async () => {
    const article = newArticle()
    article.title = '  Hocker  '
    article.photos = [new Blob(['foto'], { type: 'image/jpeg' })]
    article.audio = new Blob(['ton'], { type: 'audio/mp4' })
    const saved = await saveArticle(article)
    expect(saved.revision).toBe(1)
    expect(article.revision).toBe(0)
    const [read] = await listArticles()
    expect(read).toMatchObject({ title: 'Hocker', id: article.id, createdAt: article.createdAt })
    expect(await read.photos[0].text()).toBe('foto')
    expect(read.photos[0].type).toBe('image/jpeg')
    expect(await read.audio?.text()).toBe('ton')
    expect(read.audio?.type).toBe('audio/mp4')

    await saveArticle({ ...read, title: 'Sitzhocker', photos: [], audio: null })
    const [edited] = await listArticles()
    expect(edited).toMatchObject({ title: 'Sitzhocker', photos: [], audio: null, revision: 2 })
    expect(edited.createdAt).toBe(saved.createdAt)
  })

  it('speichert nur Artikel mit Arbeitstitel und liefert neuere Artikel zuerst', async () => {
    await expect(saveArticle({ ...newArticle(), title: '   ' })).rejects.toThrow('Arbeitstitel')
    const earlier = await saveArticle({ ...newArticle(), title: 'Eins', createdAt: '2026-01-01T14:00:00Z' })
    const later = await saveArticle({ ...newArticle(), title: 'Zwei', createdAt: '2026-01-02T14:00:00Z' })
    expect((await listArticles()).map(({ id }) => id)).toEqual([later.id, earlier.id])
  })

  it('verhindert verlorene Änderungen bei gleichzeitigem Speichern', async () => {
    const initial = await saveArticle({ ...newArticle(), title: 'Original' })
    const writes = await Promise.allSettled([
      saveArticle({ ...initial, title: 'Bearbeitung A' }),
      saveArticle({ ...initial, title: 'Bearbeitung B' }),
    ])
    expect(writes.filter((write) => write.status === 'fulfilled')).toHaveLength(1)
    expect(writes.filter((write) => write.status === 'rejected')).toHaveLength(1)
    const [current] = await listArticles()
    expect(current.revision).toBe(2)
    expect(await deleteArticle(initial)).toBe(false)
    expect(await deleteArticle(current)).toBe(true)
    expect(await listArticles()).toEqual([])
    await expect(saveArticle(initial)).rejects.toThrow('gelöscht')
  })

  it('löscht nach Bestätigung nur unveränderte Artikel des Exportzeitpunkts', async () => {
    const remove = await saveArticle({ ...newArticle(), title: 'Exportiert' })
    const keep = await saveArticle({ ...newArticle(), title: 'Ebenfalls exportiert' })
    const refs = [remove, keep]
    const edited = await saveArticle({ ...keep, title: 'Später bearbeitet' })
    const newItem = await saveArticle({ ...newArticle(), title: 'Neu hinzugefügt' })
    expect(await deleteExportedArticles(refs)).toBe(1)
    expect(await deleteExportedArticles(refs)).toBe(0)
    expect((await listArticles()).map(({ id }) => id).sort()).toEqual([edited.id, newItem.id].sort())
  })

  it('erhält Medien und MIME-Typen, wenn der Browser keine Blobs in IndexedDB speichern kann', async () => {
    const native = await saveArticle({
      ...newArticle(), title: 'Schon vorhanden', photos: [new Blob(['alt'], { type: 'image/jpeg' })],
    })
    const originalPut = IDBObjectStore.prototype.put
    let failedBlobWrites = 0
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if (value.photos.some((photo: unknown) => photo instanceof Blob)) {
        failedBlobWrites++
        throw new DOMException('Error preparing Blob/File data', 'UnknownError')
      }
      return originalPut.call(this, value, key)
    })
    const saved = await saveArticle({
      ...newArticle(), title: 'Mit Ersatzformat',
      photos: [new Blob(['weiß'], { type: 'image/jpeg' })],
      audio: new Blob(['Ton'], { type: 'audio/mp4' }),
    })
    expect(failedBlobWrites).toBe(1)
    const articles = await listArticles()
    expect(articles).toHaveLength(2)
    expect(await articles.find(a => a.id === native.id)!.photos[0].text()).toBe('alt')
    const updated = await saveArticle({ ...articles.find(a => a.id === saved.id)!, title: 'Bearbeitet' })
    expect(updated.revision).toBe(2)
    expect(failedBlobWrites).toBe(1)
    expect(updated.photos[0].type).toBe('image/jpeg')
    expect(await updated.photos[0].text()).toBe('weiß')
    expect(updated.audio?.type).toBe('audio/mp4')
    expect(await updated.audio?.text()).toBe('Ton')
    expect(await deleteArticle(updated)).toBe(true)
  })
})
