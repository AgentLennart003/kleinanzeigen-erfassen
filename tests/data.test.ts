import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteArticle, deleteExportedArticles, getArticle, listArticleSummaries, listArticles, newArticle, saveArticle } from '../src/data'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

function openVersion(version: number, upgrade?: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('anzeigenerfassung', version)
    request.onupgradeneeded = () => upgrade?.(request.result)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function recording(id: string, content: string, durationSeconds = 3.5) {
  return { id, blob: new Blob([content], { type: 'audio/mp4' }), durationSeconds }
}

describe('lokale Artikelspeicherung', () => {
  it('speichert Foto- und Audiodaten über getrennte Datenbankverbindungen hinweg', async () => {
    const article = newArticle()
    article.title = '  Hocker  '
    article.photos = [new Blob(['foto'], { type: 'image/jpeg' })]
    article.recordings = [recording('erster-clip', 'ton'), recording('zweiter-clip', 'ton 2', 12)]
    const saved = await saveArticle(article)
    expect(saved.revision).toBe(1)
    expect(article.revision).toBe(0)
    const [read] = await listArticles()
    expect(read).toMatchObject({ title: 'Hocker', id: article.id, createdAt: article.createdAt })
    expect(await read.photos[0].text()).toBe('foto')
    expect(read.photos[0].type).toBe('image/jpeg')
    expect(await Promise.all(read.recordings.map(clip => clip.blob.text()))).toEqual(['ton', 'ton 2'])
    expect(read.recordings.map(clip => [clip.id, clip.durationSeconds, clip.blob.type])).toEqual([
      ['erster-clip', 3.5, 'audio/mp4'], ['zweiter-clip', 12, 'audio/mp4'],
    ])

    await saveArticle({ ...read, title: 'Sitzhocker', photos: [], recordings: [] })
    const [edited] = await listArticles()
    expect(edited).toMatchObject({ title: 'Sitzhocker', photos: [], recordings: [], revision: 2 })
    expect(edited.createdAt).toBe(saved.createdAt)
  })

  it('übernimmt v1 mit Blobs, Byte-Ersatzformat und leerer Aufnahme ohne Datenverlust', async () => {
    const oldDb = await openVersion(1, db => db.createObjectStore('artikel', { keyPath: 'id' }))
    const fields = {
      createdAt: '2025-05-02T08:45:00.000Z', updatedAt: '2025-06-02T12:15:00.000Z',
      revision: 4, title: 'Bestandsartikel',
    }
    const nativeAudio = new Blob(['Klang'], { type: 'audio/mp4' })
    const byteAudio = { data: await nativeAudio.arrayBuffer(), mime: nativeAudio.type }
    const photo = new Blob(['Bild'], { type: 'image/jpeg' })
    const bytePhoto = { data: await photo.arrayBuffer(), mime: photo.type }
    await new Promise<void>((resolve, reject) => {
      const tx = oldDb.transaction('artikel', 'readwrite')
      const store = tx.objectStore('artikel')
      store.put({ ...fields, id: 'native', photos: [photo], audio: nativeAudio })
      store.put({ ...fields, id: 'bytes', photos: [bytePhoto], audio: byteAudio })
      store.put({ ...fields, id: 'ohne', photos: [], audio: null })
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    // This mimics how running v1 clients release their connection on upgrade.
    oldDb.onversionchange = () => oldDb.close()
    expect(await listArticleSummaries()).toHaveLength(3)
    expect(await (await getArticle('bytes'))!.recordings[0].blob.text()).toBe('Klang')
    const migrated = await listArticles()
    expect(migrated).toHaveLength(3)
    for (const article of migrated) {
      expect(article).toMatchObject({ ...fields, notes: '' })
      expect(article).not.toHaveProperty('audio')
      if (article.id === 'ohne') {
        expect(article.recordings).toEqual([])
      } else {
        expect(article.recordings).toHaveLength(1)
        expect(article.recordings[0]).toMatchObject({ durationSeconds: null })
        expect(article.recordings[0].blob.type).toBe('audio/mp4')
        expect(await article.recordings[0].blob.text()).toBe('Klang')
        expect(article.photos[0].type).toBe('image/jpeg')
        expect(await article.photos[0].text()).toBe('Bild')
      }
    }
    expect((await listArticles()).map(article => article.recordings[0]?.id))
      .toEqual(migrated.map(article => article.recordings[0]?.id))
    await expect(openVersion(1)).rejects.toMatchObject({ name: 'VersionError' })

    const previous = migrated.find(article => article.id === 'bytes')!
    await saveArticle({ ...previous, recordings: [...previous.recordings, recording('mehr', 'Zusatz')] })
    const changed = (await listArticles()).find(article => article.id === previous.id)!
    expect(changed).toMatchObject({ revision: 5, createdAt: fields.createdAt })
    expect(await Promise.all(changed.recordings.map(clip => clip.blob.text()))).toEqual(['Klang', 'Zusatz'])
    expect(await deleteArticle(previous)).toBe(false)
    await saveArticle({ ...changed, recordings: [changed.recordings[1]] })
    const afterRemoval = (await listArticles()).find(article => article.id === previous.id)!
    expect(afterRemoval.recordings.map(clip => clip.id)).toEqual(['mehr'])
    expect(await afterRemoval.photos[0].text()).toBe('Bild')
  })

  it('öffnet v2-Daten und ergänzt Notizen ohne Verlust von Fotos oder Aufnahmen', async () => {
    const db = await openVersion(2, db => {
      db.createObjectStore('artikel', { keyPath: 'id' }).createIndex('erstellt-id-titel', ['createdAt', 'id', 'title'])
    })
    const old = {
      id: 'v2', title: 'Schreibtisch', createdAt: '2026-02-14T12:00:00Z', updatedAt: '2026-02-15T09:00:00Z',
      revision: 4, photos: [new Blob(['Foto'])], recordings: [recording('a', 'Eins'), recording('b', 'Zwei')],
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('artikel', 'readwrite')
      tx.objectStore('artikel').add(old)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()

    const article = (await getArticle(old.id))!
    expect(article).toMatchObject({ updatedAt: old.updatedAt, revision: 4, notes: '' })
    expect(await listArticleSummaries()).toEqual([{ id: old.id, title: old.title }])
    const notes = '  Maße: 80 × 60 cm\nhttps://example.org/a?x=1&y=2\nhttps://example.org/b  '
    await saveArticle({ ...article, notes })
    const edited = (await getArticle(old.id))!
    expect(edited).toMatchObject({ title: old.title, createdAt: old.createdAt, revision: 5, notes })
    expect(await edited.photos[0].text()).toBe('Foto')
    expect(await Promise.all(edited.recordings.map(clip => clip.blob.text()))).toEqual(['Eins', 'Zwei'])
    expect(edited.recordings.map(clip => clip.id)).toEqual(['a', 'b'])
    await expect(openVersion(2)).rejects.toMatchObject({ name: 'VersionError' })
    await saveArticle({ ...edited, notes: '' })
    expect((await getArticle(old.id))?.notes).toBe('')
  })

  it('speichert nur Artikel mit Arbeitstitel und liefert neuere Artikel zuerst', async () => {
    await expect(saveArticle({ ...newArticle(), title: '   ' })).rejects.toThrow('Arbeitstitel')
    const earlier = await saveArticle({ ...newArticle(), title: 'Eins', createdAt: '2026-01-01T14:00:00Z' })
    const later = await saveArticle({ ...newArticle(), title: 'Zwei', createdAt: '2026-01-02T14:00:00Z' })
    expect((await listArticles()).map(({ id }) => id)).toEqual([later.id, earlier.id])
  })

  it('liest für die Übersicht ausschließlich Indexschlüssel und öffnet gezielt einen Artikel', async () => {
    const earlier = await saveArticle({ ...newArticle(), title: 'Eins', createdAt: '2026-01-01T00:00:00Z' })
    const later = await saveArticle({ ...newArticle(), title: 'Zwei', createdAt: '2026-01-04T00:00:00Z' })
    const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll')
    const get = vi.spyOn(IDBObjectStore.prototype, 'get')
    expect(await listArticleSummaries()).toEqual([{ id: later.id, title: 'Zwei' }, { id: earlier.id, title: 'Eins' }])
    expect(getAll).not.toHaveBeenCalled()
    expect(get).not.toHaveBeenCalled()
    expect((await getArticle(later.id))?.title).toBe('Zwei')
    expect(await getArticle('gelöscht')).toBeUndefined()
    expect(get.mock.calls).toEqual([[later.id], ['gelöscht']])
    await saveArticle({ ...earlier, title: 'Umbenannt' })
    await deleteArticle(later)
    expect(await listArticleSummaries()).toEqual([{ id: earlier.id, title: 'Umbenannt' }])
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
      if (value.photos.some((photo: unknown) => photo instanceof Blob)
        || value.recordings.some((clip: { blob: unknown }) => clip.blob instanceof Blob)) {
        failedBlobWrites++
        throw new DOMException('Error preparing Blob/File data', 'UnknownError')
      }
      return originalPut.call(this, value, key)
    })
    const saved = await saveArticle({
      ...newArticle(), title: 'Mit Ersatzformat',
      photos: [new Blob(['weiß'], { type: 'image/jpeg' })],
      recordings: [recording('eins', 'Ton', 4), recording('zwei', 'Nächster Ton', 7)],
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
    expect(updated.recordings.map(clip => clip.blob.type)).toEqual(['audio/mp4', 'audio/mp4'])
    expect(updated.recordings.map(clip => clip.durationSeconds)).toEqual([4, 7])
    expect(await Promise.all(updated.recordings.map(clip => clip.blob.text()))).toEqual(['Ton', 'Nächster Ton'])
    expect(await deleteArticle(updated)).toBe(true)
  })
})
