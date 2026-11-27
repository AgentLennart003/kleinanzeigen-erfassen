export interface VoiceRecording {
  id: string
  blob: Blob
  durationSeconds: number | null
}

export interface Article {
  id: string
  title: string
  notes: string
  createdAt: string
  updatedAt: string
  revision: number
  photos: Blob[]
  recordings: VoiceRecording[]
}

export type ArticleRef = Pick<Article, 'id' | 'revision'>
export type ArticleSummary = Pick<Article, 'id' | 'title'>

type StoredMedia = Blob | { mime: string; data: ArrayBuffer }
type StoredRecording = Omit<VoiceRecording, 'blob'> & { blob: StoredMedia }
type StoredArticle = Omit<Article, 'photos' | 'recordings'> & { photos: StoredMedia[]; recordings: StoredRecording[] }
type ReadableArticle = Omit<StoredArticle, 'notes' | 'recordings'> & {
  notes?: string
  recordings?: StoredRecording[]
  audio?: StoredMedia | null
}

function readMedia(media: StoredMedia): Blob {
  return 'mime' in media ? new Blob([media.data], { type: media.mime }) : media
}

function readArticle({ photos, audio, recordings, notes = '', ...fields }: ReadableArticle): Article {
  // V1 did not store a duration. A stable ID also identifies its recording
  // across separate reads before the article's first edit in this version.
  const clips = recordings ?? (audio ? [{ id: fields.id + '-audio', blob: audio, durationSeconds: null }] : [])
  return {
    ...fields,
    notes,
    photos: photos.map(readMedia),
    recordings: clips.map(clip => ({ ...clip, blob: readMedia(clip.blob) })),
  }
}

async function storeAsBytes(article: Article): Promise<StoredArticle> {
  async function encode(blob: Blob) {
    return { mime: blob.type, data: await blob.arrayBuffer() }
  }
  // Finish all Blob reads before opening the IndexedDB transaction.
  const photos = []
  for (const photo of article.photos) photos.push(await encode(photo))
  const recordings = []
  for (const clip of article.recordings) recordings.push({ ...clip, blob: await encode(clip.blob) })
  return { ...article, photos, recordings }
}

const databaseName = 'anzeigenerfassung'
const storeName = 'artikel'
const summaryIndex = 'erstellt-id-titel'

export function newArticle(): Article {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    title: '',
    notes: '',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    photos: [],
    recordings: [],
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('Dieser Browser stellt keinen lokalen Artikelspeicher bereit.'))
      return
    }
    // Older clients omit newer fields from their exports and can then delete the articles.
    const request = indexedDB.open(databaseName, 3)
    let blocked = false
    request.onupgradeneeded = event => {
      // v2 already has the summary index. Notes need no record migration.
      if (event.oldVersion >= 2) return
      const store = event.oldVersion === 0 ? request.result.createObjectStore(storeName, { keyPath: 'id' })
        : request.transaction!.objectStore(storeName)
      store.createIndex(summaryIndex, ['createdAt', 'id', 'title'])
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('Bitte schließe andere geöffnete Fenster der App und versuche es erneut.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
}

// Submit related requests inside IndexedDB event callbacks so Safari keeps
// the transaction active. Report success only after the complete event.
async function transaction<T>(
  mode: IDBTransactionMode,
  submit: (store: IDBObjectStore, result: (value: T) => void, fail: (cause: Error) => void) => void,
): Promise<T> {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      let value: T
      let failure: Error | undefined
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => {
        const error = failure ?? tx.error
        reject(error?.name === 'QuotaExceededError'
          ? new Error('Der Gerätespeicher ist voll. Bitte schaffe Speicherplatz und speichere erneut.')
          : error ?? new Error('Der lokale Speichervorgang wurde abgebrochen.'))
      }
      const fail = (cause: Error) => {
        failure = cause
        tx.abort()
      }
      try {
        submit(tx.objectStore(storeName), (next) => { value = next }, fail)
      } catch (error) {
        fail(error instanceof Error ? error : new Error('Der lokale Speicher ist nicht verfügbar.'))
      }
    })
  } finally {
    db.close()
  }
}

export async function listArticles(): Promise<Article[]> {
  const articles = await transaction<ReadableArticle[]>('readonly', (store, result) => {
    const request = store.getAll()
    request.onsuccess = () => result(request.result)
  })
  return articles.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)).map(readArticle)
}

export function listArticleSummaries(): Promise<ArticleSummary[]> {
  return transaction('readonly', (store, result) => {
    const summaries: ArticleSummary[] = []
    // openKeyCursor exposes just the index key, even for old byte-backed media.
    const request = store.index(summaryIndex).openKeyCursor(null, 'prev')
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        result(summaries)
        return
      }
      const [, id, title] = cursor.key as [string, string, string]
      summaries.push({ id, title })
      cursor.continue()
    }
  })
}

export async function getArticle(id: string): Promise<Article | undefined> {
  const article = await transaction<ReadableArticle | undefined>('readonly', (store, result) => {
    const request = store.get(id)
    request.onsuccess = () => result(request.result)
  })
  return article ? readArticle(article) : undefined
}

let persistenceRequested = false

async function requestPersistentStorage(): Promise<void> {
  if (persistenceRequested) return
  persistenceRequested = true
  try {
    await globalThis.navigator?.storage?.persist?.()
  } catch {
    // IndexedDB still works when the browser declines persistent storage.
  }
}

function writeArticle(candidate: StoredArticle): Promise<StoredArticle> {
  return transaction<StoredArticle>('readwrite', (store, result, fail) => {
    const request = store.get(candidate.id)
    request.onsuccess = () => {
      const current: ReadableArticle | undefined = request.result
      if (candidate.revision !== (current?.revision ?? 0)) {
        fail(new Error('Dieser Artikel wurde inzwischen geändert oder gelöscht. Bitte öffne ihn erneut.'))
        return
      }
      const next: StoredArticle = {
        ...candidate,
        createdAt: current?.createdAt ?? candidate.createdAt,
        updatedAt: new Date().toISOString(),
        revision: candidate.revision + 1,
      }
      try {
        const write = store.put(next)
        write.onsuccess = () => result(next)
        write.onerror = () => fail(write.error ?? new Error('Der Artikel konnte nicht gespeichert werden.'))
      } catch (error) {
        fail(error instanceof Error ? error : new Error('Der Artikel konnte nicht gespeichert werden.'))
      }
    }
  })
}

// Some WebKit storage implementations accept structured data but fail to
// persist Blob objects. Prefer native, disk-backed Blobs when supported.
let useByteStorage = false

export async function saveArticle(article: Article): Promise<Article> {
  const title = article.title.trim()
  if (!title) throw new Error('Bitte gib einen Arbeitstitel ein.')
  const candidate = { ...article, title, photos: [...article.photos], recordings: article.recordings.map(clip => ({ ...clip })) }
  let saved: StoredArticle
  if (useByteStorage) {
    saved = await writeArticle(await storeAsBytes(candidate))
  } else {
    try {
      saved = await writeArticle(candidate)
    } catch (error) {
      const mediaPresent = candidate.photos.length > 0 || candidate.recordings.length > 0
      if (!mediaPresent || !(error instanceof Error) || !['UnknownError', 'DataCloneError'].includes(error.name)) throw error
      saved = await writeArticle(await storeAsBytes(candidate))
      useByteStorage = true
    }
  }
  void requestPersistentStorage()
  return { ...saved, photos: candidate.photos, recordings: candidate.recordings }
}

export function deleteExportedArticles(refs: ArticleRef[]): Promise<number> {
  const versions = new Map(refs.map(({ id, revision }) => [id, revision]))
  return transaction('readwrite', (store, result) => {
    let deleted = 0
    result(deleted)
    for (const [id, revision] of versions) {
      const request = store.get(id)
      request.onsuccess = () => {
        const article: ReadableArticle | undefined = request.result
        if (article && article.revision === revision) {
          store.delete(id)
          result(++deleted)
        }
      }
    }
  })
}

export async function deleteArticle(ref: ArticleRef): Promise<boolean> {
  return (await deleteExportedArticles([ref])) === 1
}
